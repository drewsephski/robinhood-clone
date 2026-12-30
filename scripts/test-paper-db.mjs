import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { assets } from '../src/components/investing/market.ts';
import { initialBook } from '../src/trading/legacy.ts';
import { simulate } from '../src/server/paper/feed.ts';
import { buyingPower } from '../src/trading/engine.ts';

test('Postgres serializes concurrent submissions, preserves history and resumes after restart', async (t) => {
  const schema = 'paper_test_' + process.pid;
  const options = {
    host: join(homedir(), '.local', 'share', 'summit-pg'),
    port: 55436,
    user: 'paper',
    database: 'postgres',
    connection: { search_path: schema },
  };
  const sql = postgres(options);
  await sql`create schema ${sql(schema)}`;
  t.after(async () => {
    await sql`drop schema ${sql(schema)} cascade`;
    await sql.end();
  });
  for (const file of readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await sql.unsafe(readFileSync('migrations/' + file, 'utf8'));
  for (const a of assets)
    await sql`insert into instrument values(${a.ticker},${a.name},${!!a.crypto},1)`;
  globalThis.paperSql = sql;
  const { accountRequest, processAccount } = await import('../src/server/paper/accounts.ts');
  const { publish } = await import('../src/server/paper/worker.ts');
  const { timeline, history } = await import('../src/server/paper/history.ts');
  const { db } = await import('../src/server/paper/db.ts');
  const f = simulate(Date.now());
  f.liquidity = 100000000;
  await publish(f);
  const account = (action) => accountRequest('first', 'Crypto', null, action);
  const initial = await accountRequest('first', 'Crypto', JSON.stringify(initialBook('Crypto')));
  assert.ok(initial.state.imported);
  const order = {
    mode: 'Dollars',
    input: '1500',
    side: 'Buy',
    symbol: 'BTC',
    limit: '50000',
    tif: 'GTC',
  };
  const submit = (key, o = order) => account({ key, command: { type: 'order', order: o } });
  const receipts = await Promise.all(Array.from({ length: 12 }, () => submit('identical-key')));
  assert.ok(
    receipts.every((x) => x.receipt.id === 'identical-key' && x.receipt.status === 'Pending'),
  );
  await assert.rejects(submit('identical-key', { ...order, input: '400' }));
  const rejected = await submit('another-key-1');
  assert.equal(rejected.receipt.status, 'Rejected');
  const second = await account();
  assert.equal(buyingPower(second.state), 84025);
  await account({ key: 'cancel-command', command: { type: 'cancel', id: 'identical-key' } });
  const concurrent = await Promise.all(['one', 'two'].map((k) => submit('concurrent-' + k)));
  assert.deepEqual(concurrent.map((x) => x.receipt.status).sort(), ['Pending', 'Rejected']);
  const other = await accountRequest('second', 'Crypto');
  assert.equal(other.state.orders.length, 0);
  const [{ id }] = await sql`select id from paper_account where owner='first'`;
  const pending = (await account()).state.pending[0];
  await account({ key: 'cancel-again', command: { type: 'cancel', id: pending.id } });
  const partial = await submit('partial-market', {
    ...order,
    mode: 'Shares',
    side: 'Sell',
    symbol: 'ETH',
    input: '2.5',
    limit: '',
  });
  assert.equal(partial.receipt.status, 'Partial');
  const before = (await account()).state.cash;
  await processAccount(id, f);
  assert.equal((await account()).state.cash, before);
  // A new connection in another Node process must resume the persisted remainder.
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [
    '--input-type=module',
    '-e',
    `
 import postgres from 'postgres';
 globalThis.paperSql=postgres(${JSON.stringify(options)});
 const {processAccount}=await import('./src/server/paper/accounts.ts');
 const f=${JSON.stringify(f)};
 f.time+=3000;f.quotes.ETH.time+=3000;
 await processAccount('${id}',f);
 await globalThis.paperSql.end();
 `,
  ]);
  const resumed = await account();
  assert.equal(resumed.state.pending[0].filled, 200000000);
  f.time += 5000;
  f.quotes.ETH.time += 5000;
  await processAccount(id, f);
  const flat = await account();
  assert.equal(flat.state.pending.length, 0);
  assert.equal(flat.state.orders.find((o) => o.id === 'partial-market').status, 'Filled');
  const beforeDeposit = (await timeline(id, 0)).at(-1);
  await account({ key: 'test-deposit', command: { type: 'deposit', input: '450' } });
  const after = (await timeline(id, 0)).at(-1);
  assert.equal(after.value - beforeDeposit.value, 45000);
  assert.equal(after.performance, beforeDeposit.performance);
  for (let i = 0; i < 27; i++)
    await submit('small-orders-' + i, { ...order, input: '1', limit: '' });
  assert.ok((await history(db, id, 25)).transactions.length > 0);
  await assert.rejects(sql`update journal set cash=0`);
  const [totals] =
    await sql`select sum(cash) as cash,sum(cash+inventory+income+capital) as imbalance from journal where account=${id}`;
  assert.equal(Number(totals.imbalance), 0);
  assert.equal(Number(totals.cash), (await account()).state.cash);
  await t.test(
    'real Better Auth sessions isolate accounts, stream revisions and reject forged requests',
    async (t) => {
      const { mkdtempSync, rmSync } = await import('node:fs');
      const { tmpdir } = await import('node:os');
      const { getMigrations } = await import('better-auth/db/migration');
      const dir = mkdtempSync(join(tmpdir(), 'paper-auth-'));
      const origin = 'http://localhost:8081';
      Object.assign(process.env, {
        SUMMIT_DATA_DIR: dir,
        BETTER_AUTH_URL: origin,
        BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
      });
      t.after(() => {
        globalThis.summitDb.close();
        rmSync(dir, { recursive: true, force: true });
      });
      const { auth } = await import('../src/server/auth.ts');
      await (await getMigrations(auth.options)).runMigrations();
      const { POST, GET } = await import('../src/app/api/paper+api.ts');
      const login = await auth.handler(
        new Request(origin + '/api/auth/sign-in/anonymous', {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        }),
      );
      const cookie = login.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; ');
      const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
      const headers = {
        origin,
        cookie,
        'x-paper-user': session.user.id,
        'content-type': 'application/json',
      };
      const url = origin + '/api/paper';
      const post = (body = {}, extra = {}) =>
        POST(
          new Request(url, {
            method: 'POST',
            headers: { ...headers, ...extra },
            body: JSON.stringify({ account: 'Crypto', ...body }),
          }),
        );
      assert.equal((await post({}, { cookie: '' })).status, 401);
      assert.equal((await post({}, { 'x-paper-user': 'another' })).status, 401);
      assert.equal((await post({}, { origin: 'https://untrusted.invalid' })).status, 403);
      assert.equal((await post({ account: 'constructor' })).status, 400);
      assert.equal((await post({ legacy: '{' })).status, 422);
      const first = await (await post()).json();
      const stream = await GET(new Request(url + '?account=Crypto&type=stream', { headers }));
      const reader = stream.body.getReader();
      const update = async () =>
        JSON.parse(new TextDecoder().decode((await reader.read()).value).slice(6));
      assert.equal((await update()).revision, first.state.revision);
      const action = { key: 'second-device-1', command: { type: 'withdraw', input: '5.12' } };
      const second = await (await post({ action })).json();
      assert.equal(second.state.cash, first.state.cash - 512);
      assert.equal((await update()).revision, second.state.revision);
      await reader.cancel();
      assert.equal((await (await post({ action })).json()).state.cash, second.state.cash);
      assert.equal(
        (
          await post({
            action: {
              key: 'test-input-000',
              command: { type: 'order', order: { ...order, symbol: 'NVDA' } },
            },
          })
        ).status,
        422,
      );
      await auth.handler(
        new Request(origin + '/api/auth/sign-out', { method: 'POST', headers, body: '{}' }),
      );
      assert.equal((await post()).status, 401);
    },
  );
  await t.test('offline fills, in-app alerts and recurring buys settle exactly once', async () => {
    const initial = await accountRequest('scheduled', 'Crypto');
    const add = (kind, input) =>
      accountRequest('scheduled', 'Crypto', null, {
        key: 'automation-' + kind,
        command: { type: 'rule', symbol: 'SOL', kind, input },
      });
    await add('Above', '1');
    const scheduled = await add('Daily', '25');
    const [{ id }] = await sql`select id from paper_account where owner='scheduled'`;
    const due = scheduled.state.rules[1].next;
    const next = simulate(due + 2000);
    await processAccount(id, next, due + 2000);
    await processAccount(id, next, due + 2000);
    const updated = await accountRequest('scheduled', 'Crypto');
    assert.equal(updated.state.cash, initial.state.cash - 2500);
    assert.ok(updated.state.rules[0].triggered);
    assert.equal(updated.state.orders.length, 1);
    await assert.rejects(
      sql`update paper_order set ticket=jsonb_set(ticket,'{status}','"Pending"') where account=${id}`,
    );
  });
  await t.test(
    'stored NVDA repricing preserves ownership, cash, journal and earlier valuations',
    async () => {
      const before = simulate(Date.now());
      before.quotes.NVDA.last = 184260000;
      await publish(before);
      const opened = await accountRequest(
        'price-test',
        'Investing',
        JSON.stringify(initialBook('Investing')),
      );
      const [{ id }] = await sql`select id from paper_account where owner='price-test'`;
      const [original] = await timeline(id, 0);
      const after = structuredClone(before);
      after.quotes.NVDA.last += 1000000;
      await publish(after, before);
      await processAccount(id, after, Date.now() + 60000);
      const points = await timeline(id, 0);
      assert.deepEqual(points[0], original);
      assert.equal(points.at(-1).value - original.value, 856590);
      const reopened = await accountRequest('price-test', 'Investing');
      assert.deepEqual(reopened.state, opened.state);
    },
  );
});
