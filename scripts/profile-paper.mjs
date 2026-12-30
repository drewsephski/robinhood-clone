// Only run on the private helper. No order payloads, cookies or owner identifiers are logged.
import assert from 'node:assert/strict';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import postgres from 'postgres';
import { isolated } from './paper-test-schema.mjs';
import { simulate } from '../src/server/paper/feed.ts';

let cleanup,
  observer,
  statements = 0;
const ms = () => performance.now();
const pct = (xs, p) => Math.round(xs.sort((a, b) => a - b)[Math.ceil(xs.length * p) - 1] * 10) / 10;
try {
  const { sql, options } = await isolated(
    {
      after: (fn) => {
        cleanup = fn;
      },
    },
    () => {
      statements++;
    },
  );
  const { accountRequest } = await import('../src/server/paper/accounts.ts');
  const { publish } = await import('../src/server/paper/worker.ts');
  const { audit } = await import('../src/server/paper/audit.ts');
  observer = postgres({ ...options, max: 1, connection: { application_name: 'profile_observer' } });
  const app = options.connection.application_name;
  const request = (owner, key) =>
    accountRequest(
      owner,
      'Crypto',
      null,
      key ? { key, command: { type: 'deposit', input: '0.01' } } : undefined,
      true,
    );
  await publish(simulate(Date.now()));
  const users = Array.from({ length: 32 }, (_, i) => 'caller' + i);
  const opening = await Promise.all(users.map((user) => request(user)));
  const loop = monitorEventLoopDelay({ resolution: 5 });
  loop.enable();
  async function run(label, owners, batches, duplicate = false) {
    let active = true,
      maxBlocked = 0,
      samples = 0,
      blocked = 0;
    const observe = (async () => {
      while (active) {
        const [r] =
          await observer`select count(*)::int as waiting from pg_stat_activity where datname=current_database()
          and application_name=${app} and wait_event_type='Lock'`;
        maxBlocked = Math.max(maxBlocked, r.waiting);
        blocked += r.waiting;
        samples++;
        await sleep(4);
      }
    })();
    const latencies = [],
      other = [];
    statements = 0;
    loop.reset();
    const begin = ms();
    try {
      for (let batch = 0; batch < batches; batch++) {
        await Promise.all(
          owners.map(async (owner, i) => {
            const start = ms();
            await request(
              owner,
              label + '-order-' + batch + '-' + (duplicate ? Math.floor(i / 2) : i),
            );
            latencies.push(ms() - start);
            if (owner !== users[0]) other.push(ms() - start);
          }),
        );
      }
    } finally {
      active = false;
      await observe;
    }
    console.log(label, {
      calls: latencies.length,
      statements,
      perSecond: Math.round((latencies.length * 1000) / (ms() - begin)),
      p50: pct(latencies, 0.5),
      p95: pct(latencies, 0.95),
      p99: pct(latencies, 0.99),
      otherP95: other.length ? pct(other, 0.95) : null,
      maxBlocked,
      avgBlocked: +(blocked / samples).toFixed(2),
      loopMaxMs: Math.round(loop.max / 1e6),
    });
  }
  await run('independent', users, 32);
  await run(
    'single',
    users.map(() => users[0]),
    32,
  );
  await run(
    'retry',
    users.map(() => users[0]),
    32,
    true,
  );
  // Controlled 3 ms write delay for just one account. Other users should still make progress.
  await sql.unsafe(`create function slow_writer() returns trigger language plpgsql as $$
    begin perform pg_sleep(0.003);return new;end $$;
    create trigger busy before update on paper_account for each row
    when (old.owner='caller0') execute function slow_writer()`);
  await run('delayed', [...Array(24).fill(users[0]), ...users.slice(1, 9)], 10);
  loop.disable();
  const [counts] = await sql`select count(*)::int as n from journal where kind='Deposit'`;
  assert.equal(counts.n, 2880);
  const final = await request(users[0]);
  assert.equal(final.state.cash - opening[0].state.cash, 32 + 1024 + 512 + 240);
  await audit();
  console.log('Reconciled', counts.n, 'unique deposits.');
} finally {
  await observer?.end();
  await cleanup?.();
}
