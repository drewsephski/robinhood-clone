import assert from 'node:assert/strict';
import { isolated } from './paper-test-schema.mjs';
import { seed } from '../src/server/paper/validation.ts';
import { simulate } from '../src/server/paper/feed.ts';
import { buyingPower, cancel, match, place, reconcile, transfer } from '../src/trading/engine.ts';

const started = () => performance.now();
const elapsed = (t) => Math.round(started() - t);
const order = { side: 'Buy', mode: 'Dollars', symbol: 'BTC', input: '1', limit: '', tif: 'GTC' };

function exercise(rounds) {
  const start = started();
  let x = 736428;
  const rand = (n) => Math.floor(((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n);
  const s = seed('Crypto').state;
  const f = simulate(Date.parse('2026-12-30T16:00:00Z'));
  const holdings = structuredClone(s.positions);
  const exact = { Buy: 0n, Sell: 0n },
    cents = { Buy: 0n, Sell: 0n };
  let cash = BigInt(s.cash),
    realized = 0n;
  const counts = {};
  function count(status) {
    counts[status] = (counts[status] ?? 0) + 1;
  }
  for (let i = 0; i < rounds; i++) {
    f.clock = f.time += 1000;
    f.liquidity = 1 + rand(300000000);
    const symbol = ['BTC', 'ETH', 'SOL'][rand(3)];
    const q = f.quotes[symbol];
    q.time = f.clock;
    q.ask = q.last = 10000 + rand(120000000000);
    q.bid = q.ask - 1000;
    q.stale = rand(40) === 0;
    q.openNow = rand(20) !== 0;
    q.expires = f.clock + 12000;
    const n = rand(12);
    if (n === 0) {
      const amount = buyingPower(s) > 50000 && rand(2) ? -50000 : 50000;
      if (s.cash + amount <= 1e9) {
        transfer(s, amount);
        cash += BigInt(amount);
        count('Transfer');
      }
    } else {
      let o = s.pending[rand(s.pending.length)];
      if (!o || (s.pending.length < 40 && n > 6)) {
        const dollars = rand(2);
        o = place(
          s,
          {
            ...order,
            symbol,
            side: rand(2) ? 'Buy' : 'Sell',
            mode: dollars ? 'Dollars' : 'Shares',
            input: dollars
              ? ((1 + rand(100000)) / 100).toFixed(2)
              : ((1 + rand(500000000)) / 1e8).toFixed(8),
            limit: rand(3) ? '' : String(rand(120000) + 1),
            tif: rand(2) ? 'Day' : 'GTC',
          },
          'test-' + i,
          f,
          f.time,
        );
      }
      if (n === 1 && s.pending.includes(o)) cancel(s, o, f.time);
      else {
        const e = match(s, o, f, f.time);
        if (e) {
          count('Execution');
          const buy = e.kind === 'Buy',
            lot = holdings[e.symbol] ?? { units: 0, cost: 0 };
          const units = BigInt(Math.abs(e.units));
          const basis = buy
            ? -BigInt(e.cash)
            : -(BigInt(lot.cost) * units + BigInt(lot.units) / 2n) / BigInt(lot.units);
          assert.equal(BigInt(e.inventory), basis);
          assert.equal(e.cash + e.inventory + e.income + e.capital, 0);
          lot.units += e.units;
          lot.cost += Number(basis);
          holdings[e.symbol] = lot;
          cash += BigInt(e.cash);
          realized += BigInt(e.cash) + basis;
          exact[e.kind] += units * BigInt(e.price);
          cents[e.kind] += BigInt(Math.abs(e.cash));
          assert.equal(cents[e.kind], (exact[e.kind] + 500000000000n) / 1000000000000n);
          assert.equal(s.positions[e.symbol]?.units ?? 0, lot.units);
          assert.equal(s.positions[e.symbol]?.cost ?? 0, lot.cost);
          if (o.limit) assert.ok(buy ? e.price <= o.price : e.price >= o.price);
          assert.equal(match(s, o, f, f.time), undefined);
        }
      }
      count(o.status);
    }
    assert.equal(BigInt(s.cash), cash);
    assert.equal(BigInt(s.realized), realized);
    reconcile(s);
  }
  console.log('Seeded model', { rounds, ms: elapsed(start), ...counts });
}

async function database(sql) {
  const { accountRequest } = await import('../src/server/paper/accounts.ts');
  const { publish, work } = await import('../src/server/paper/worker.ts');
  const { audit } = await import('../src/server/paper/audit.ts');
  const { timeline } = await import('../src/server/paper/history.ts');
  const submit = (owner, key, command) =>
    accountRequest(owner, 'Crypto', null, { key, command }, true);
  let frame;
  async function tick() {
    const next = simulate(Date.now(), frame);
    await publish(next, frame);
    frame = next;
  }
  await tick();
  const times = [];
  // 32 callers, eight DB connections, mixed hot account and independent books.
  const start = started();
  for (let batch = 0; batch < 128; batch++) {
    await tick();
    const commands = Array.from({ length: 32 }, async (_, i) => {
      const key = 'transaction-' + batch + '-' + Math.floor(i / 2);
      const owner = batch % 2 ? 'hot' : 'owner-' + Math.floor(i / 2);
      const cmd =
        i < 4
          ? { type: 'deposit', input: '1' }
          : { type: 'order', order: { ...order, side: i % 4 < 2 ? 'Sell' : 'Buy' } };
      const sent = started();
      const r = await submit(owner, key, cmd);
      if (r.receipt) assert.equal(r.receipt.status, 'Filled', r.receipt.reason);
      times.push(elapsed(sent));
    });
    await Promise.all(commands);
  }
  times.sort((a, b) => a - b);
  const pct = (p) => times[Math.floor(p * times.length)];
  const duration = elapsed(start);
  const [totals] = await sql`select (select count(*) from paper_command)::int as commands,
    (select count(*) from journal where kind<>'Opening')::int as postings`;
  assert.equal(totals.commands, 2048);
  assert.equal(totals.postings, 2048);
  console.log('SQL requests', {
    calls: times.length,
    ...totals,
    ms: duration,
    perSecond: Math.round((1000 * times.length) / duration),
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    max: times.at(-1),
  });
  await tick();
  const contenders = await Promise.all(
    Array.from({ length: 64 }, (_, i) =>
      submit('race', 'sell-reserve-' + i, {
        type: 'order',
        order: { ...order, mode: 'Shares', input: '0.8', side: 'Sell', limit: '1000000' },
      }),
    ),
  );
  const [win, ...others] = contenders.filter((r) => r.receipt.status === 'Pending');
  assert.ok(win && !others.length);
  await Promise.all(
    Array.from({ length: 32 }, () =>
      submit('race', 'cancel-winner', { type: 'cancel', id: win.receipt.id }),
    ),
  );
  const owners = Array.from({ length: 128 }, (_, i) => 'idle-' + i);
  await Promise.all(owners.map((owner) => accountRequest(owner, 'Crypto', null, undefined, true)));
  await tick();
  await Promise.all(
    owners.map((owner) =>
      submit(owner, 'standby-order', { type: 'order', order: { ...order, limit: '1' } }),
    ),
  );
  await sql`update paper_account set sampled=0`;
  await tick();
  const mark = started();
  await work(frame);
  console.log('Worker pass ms', elapsed(mark));
  const [{ missed }] = await sql`select count(*)::int as missed from paper_account where sampled=0`;
  assert.equal(missed, 0);
  // Cross every resting limit, deliver the first quote twice, then resume on the next.
  const crossing = structuredClone(frame);
  crossing.liquidity = 100000000;
  crossing.time = Date.now();
  Object.assign(crossing.quotes.BTC, {
    bid: 499900,
    ask: 500000,
    last: 499950,
    time: crossing.time,
  });
  const crossingStart = started();
  await publish(crossing);
  await work(crossing);
  await work(structuredClone(crossing));
  const [partial] =
    await sql`select count(*)::int as count from paper_order where id='standby-order'
    and ticket->>'status'='Partial' and (ticket->>'filled')::bigint=100000000`;
  assert.equal(partial.count, owners.length);
  const resumed = structuredClone(crossing);
  resumed.time = Date.now();
  resumed.quotes.BTC.time++;
  await publish(resumed);
  await work(resumed);
  const [filled] = await sql`select count(*)::int as count from paper_order where id='standby-order'
    and ticket->>'status'='Filled' and (ticket->>'amount')::bigint=100`;
  assert.equal(filled.count, owners.length);
  console.log('Crossing, duplicate tick and resumption ms', elapsed(crossingStart));
  await audit();
  const [{ id }] = await sql`select id from paper_account where owner='hot'`;
  const points = await timeline(id, 0);
  assert.equal(points.at(-1).flow, 12800);
  assert.ok(points.length <= 180);
  // Synthetic *test-only* year of valuations, with a transfer between chart samples.
  const end = Date.now();
  await sql`insert into valuation(account,time,value,flow,benchmark,performance)
    select ${id},${end}::bigint+n::bigint*60000,100000+n,case when n=777 then 100 else 0 end,1,1
    from generate_series(1,525600) n`;
  await sql`analyze valuation`;
  const begin = started();
  const series = await timeline(id, 0);
  assert.equal(series.at(-1).flow, 12900);
  assert.equal(series.at(-1).value, 625600);
  assert.equal(series.length, 180);
  console.log('Year timeline ms', elapsed(begin));
  await audit();
  console.log('All accounts reconciled.');
}
exercise(250000);
let cleanup;
try {
  const { sql } = await isolated({
    after: (fn) => {
      cleanup = fn;
    },
  });
  await database(sql);
} finally {
  await cleanup?.();
}
