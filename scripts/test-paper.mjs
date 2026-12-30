import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  available,
  buyingPower,
  cancel,
  equity,
  match,
  place,
  reconcile,
  transfer,
} from '../src/trading/engine.ts';
import { parseDecimal, valueOf, unitsFor, SCALE } from '../src/trading/math.ts';
import { seed } from '../src/server/paper/validation.ts';
import { session } from '../src/server/paper/calendar.ts';
import { simulate, freshness, replay } from '../src/server/paper/feed.ts';
import { initialBook } from '../src/trading/legacy.ts';
import { assets } from '../src/components/investing/market.ts';

const now = Date.parse('2026-12-30T16:00:00Z');
const request = {
  symbol: 'NVDA',
  side: 'Buy',
  mode: 'Shares',
  input: '2.25',
  limit: '',
  tif: 'Day',
};
const fresh = () => seed('Investing').state;
test('v1 opening units are price-independent and a $1 NVDA move marks up $8565.90', () => {
  const legacy = JSON.stringify(initialBook('Investing'));
  const s = seed('Investing', legacy).state;
  const { quotes } = simulate(now);
  for (const a of assets) quotes[a.ticker].last = parseDecimal(String(a.price), 6);
  const before = equity(s, quotes);
  assert.equal(before, 528473962);
  quotes.NVDA.last += 1000000;
  assert.equal(equity(s, quotes) - before, 856590);
  assert.deepEqual(seed('Investing', legacy).state, s);
  assert.equal(parseDecimal('.00000001', 8), 1);
  assert.equal(parseDecimal('1.000000001', 8), 0);
  assert.equal(valueOf(150000000, 95230000), 14285);
  assert.equal(unitsFor(1, 97521840000), 10);
});
test('holiday, early close, DST, after-hours, 24/7 crypto and stale data', () => {
  for (const day of ['2026-12-25', '2026-07-03', '2026-04-03', '2027-01-01', '2026-12-26'])
    assert.ok(!session(Date.parse(day + 'T16:00:00Z')).openNow);
  assert.equal(
    session(Date.parse('2026-11-27T16:00:00Z')).expires,
    Date.parse('2026-11-27T18:00:00Z'),
  );
  assert.equal(
    session(Date.parse('2026-03-06T22:00:00Z')).expires,
    Date.parse('2026-03-09T20:00:00Z'),
  );
  const f = simulate(now + 8 * 3600000),
    s = fresh();
  assert.ok(f.quotes.BTC.openNow);
  const o = place(s, request, 'x', f, now);
  assert.equal(match(s, o, f, now), undefined);
  assert.equal(o.status, 'Pending');
  f.clock = o.expires;
  match(s, o, f, now);
  assert.equal(o.status, 'Expired');
  assert.equal(buyingPower(s), s.cash);
  assert.equal(
    place(s, request, 'bad', freshness(simulate(now), now + 15000), now).status,
    'Rejected',
  );
});
test('partial fills, favorable limits, cancellation and reservations', () => {
  const s = fresh(),
    f = simulate(now);
  f.liquidity = SCALE;
  const o = place(s, { ...request, limit: '210' }, 'x', f, now);
  assert.equal(s.cash - buyingPower(s), 47250);
  const e = match(s, o, f, now);
  assert.ok(e.price >= f.quotes.NVDA.ask && e.price < 210000000);
  assert.equal(o.status, 'Partial');
  assert.equal(match(s, o, f, now), undefined);
  cancel(s, o, now);
  assert.equal(buyingPower(s), s.cash);
  assert.throws(() => cancel(s, o, now));
  const sale = { ...request, side: 'Sell', input: '8000', limit: '999' };
  const first = place(s, sale, 's', f, now);
  assert.ok(available(s, 'NVDA') < 600 * SCALE);
  assert.equal(place(s, sale, 's2', f, now).status, 'Rejected');
  cancel(s, first, now);
  assert.equal(place(s, { ...request, input: '8000' }, 'b', f, now).status, 'Rejected');
  reconcile(s);
});
test('seeded randomized accounting, 6000 operations', () => {
  let x = 49;
  const rand = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
  const s = fresh(),
    f = simulate(now);
  f.liquidity = 2 * SCALE;
  for (let n = 0; n < 6000; n++) {
    const buy = rand() > 0.5;
    const q = f.quotes.NVDA;
    q.time++;
    q.ask = q.last = Math.round(1e8 + rand() * 1e8);
    q.bid = q.ask - 100;
    const o = place(
      s,
      {
        ...request,
        side: buy ? 'Buy' : 'Sell',
        mode: rand() > 0.5 ? 'Dollars' : 'Shares',
        input: (rand() * 15 + 0.01).toFixed(2),
      },
      String(n),
      f,
      now,
    );
    const e = match(s, o, f, now);
    if (e) assert.equal(e.cash + e.inventory + e.income + e.capital, 0);
    if (s.pending.length) cancel(s, s.pending[0], now);
    if (n % 30 === 0) transfer(s, 1000);
    reconcile(s);
  }
});
test('replay resumes on the next record and never wraps', () => {
  const prices = Object.fromEntries(assets.map((a) => [a.ticker, a.price]));
  const feed = replay([
    { time: now, prices },
    { time: now + 1000, prices: { ...prices, NVDA: 190 } },
  ]);
  const first = feed(now);
  const next = feed(now + 1000, JSON.parse(JSON.stringify(first)));
  assert.equal(next.quotes.NVDA.last, 190000000);
  assert.ok(feed(now + 2000, next).paused);
});

test('partial settlement rounds once and sells never execute below their limit', () => {
  const s = fresh(),
    f = simulate(now);
  f.slippage = 0;
  f.liquidity = SCALE;
  f.quotes.NVDA.ask = 100005000;
  const buy = place(s, { ...request, input: '8' }, 'round', f, now);
  for (let i = 0; i < 8; i++) {
    f.quotes.NVDA.time++;
    match(s, buy, f, now + i);
  }
  assert.equal(buy.amount, 80004);
  assert.equal(buy.status, 'Filled');
  const sell = place(s, { ...request, side: 'Sell', limit: '199', input: '1' }, 'sell', f, now);
  f.quotes.NVDA.bid = 198000000;
  assert.equal(match(s, sell, f, now), undefined);
  f.quotes.NVDA.bid = 201000000;
  assert.equal(match(s, sell, f, now).cash, 20100);
  assert.equal(sell.status, 'Filled');
  reconcile(s);
});

test('gaps cannot consume another order’s reservation', () => {
  const s = fresh(),
    f = simulate(now);
  const one = place(s, { ...request, input: '1000' }, 'one', f, now);
  const two = place(s, { ...request, mode: 'Dollars', input: '140000' }, 'two', f, now);
  f.quotes.NVDA.ask = 300000000;
  f.liquidity = 2000 * SCALE;
  assert.equal(match(s, one, f, now), undefined);
  assert.equal(one.status, 'Rejected');
  assert.equal(two.reserve, 14000000);
  reconcile(s);
});

test('rounding across separate orders equals a single notional, including dollar partials', () => {
  const s = fresh(),
    f = simulate(now);
  f.slippage = 0;
  f.quotes.NVDA.ask = 100005000;
  for (let i = 0; i < 100; i++) {
    const o = place(s, { ...request, input: '1' }, 'tiny' + i, f, now);
    match(s, o, f, now);
  }
  assert.equal(fresh().cash - s.cash, 1000050);
  f.liquidity = SCALE;
  const buy = place(s, { ...request, mode: 'Dollars', input: '800.04' }, 'multi', f, now);
  for (let i = 0; i < 8; i++) {
    f.quotes.NVDA.time++;
    match(s, buy, f, now + i);
  }
  assert.equal(buy.filled, 8 * SCALE);
  assert.equal(buy.amount, 80004);
  assert.equal(buy.reserve, 0);
  reconcile(s);
});

test('one quote cannot be consumed twice, even across cancellations and reloads', () => {
  let s = fresh();
  const f = simulate(now);
  f.liquidity = SCALE;
  const a = place(s, request, 'first', f, now);
  match(s, a, f, now);
  cancel(s, a, now);
  s = JSON.parse(JSON.stringify(s));
  const b = place(s, request, 'second', f, now);
  assert.equal(match(s, b, f, now), undefined);
  f.quotes.NVDA.time++;
  assert.equal(match(s, b, f, now).units, SCALE);
  reconcile(s);
});

test('large dollar conversions reject safely and withdrawals can reduce excess sale proceeds', () => {
  const s = fresh(),
    f = simulate(now);
  assert.equal(
    place(s, { ...request, mode: 'Dollars', input: '10000000', limit: '0.01' }, 'huge', f, now)
      .status,
    'Rejected',
  );
  s.capital += 1_100_000_000;
  s.cash += 1_100_000_000;
  assert.equal(transfer(s, -100).cash, -100);
  reconcile(s);
});

test('non-mutating freshness quarantines expired frames and does not release after-hours prices at open', () => {
  const before = Date.parse('2026-12-30T14:29:59Z'),
    f = simulate(before);
  const stale = freshness(f, before + 20000);
  assert.ok(stale.quotes.BTC.stale);
  assert.ok(!f.quotes.BTC.stale);
  assert.ok(freshness(f, before + 1000).quotes.NVDA.stale);
});

test('authenticated budget recovers over time and stream slots release on disconnect', async () => {
  const { admit } = await import('../src/server/paper/limits.ts');
  assert.ok(admit('test', 60, false, 100));
  assert.equal(admit('test', 1, false, 200), undefined);
  assert.ok(admit('test', 1, false, 300));
  const leases = Array.from({ length: 6 }, () => admit('other', 1, true));
  assert.equal(admit('other', 1, true), undefined);
  leases[0].release();
  const next = admit('other', 1, true);
  assert.ok(next);
  for (const lease of [...leases, next]) lease.release();
});
