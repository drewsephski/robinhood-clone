import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/trading/catalog.ts';

test('data-only adapter requires entitlement, batches symbols and fails closed on crossed or stale quotes', async (t) => {
  process.env.PAPER_MODE = 'alpaca';
  process.env.PAPER_DATA_AUTHORIZED = 'no';
  const { provider } = await import('../src/server/paper/feed.ts');
  const fetchQuotes = provider();
  const now = Date.parse('2026-12-30T16:00:00Z');
  await assert.rejects(fetchQuotes(now), /Authorized/);
  process.env.PAPER_DATA_AUTHORIZED = 'yes';
  process.env.PAPER_DATA_KEY = process.env.PAPER_DATA_SECRET = 'unit-test';
  const stamp = new Date(now).toISOString();
  let crossed = false;
  const calls = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.origin, 'https://data.alpaca.markets');
    assert.ok(url.pathname.endsWith('/snapshots'));
    const quotes = Object.fromEntries(
      url.searchParams
        .get('symbols')
        .split(',')
        .map((symbol) => [
          symbol,
          {
            latestQuote: { ap: 100.1, bp: crossed && symbol === 'NVDA' ? 110 : 99.99, t: stamp },
            latestTrade: { p: 100, t: stamp },
            dailyBar: { h: 105, o: 101, l: 97, v: 10000 },
            prevDailyBar: { c: 102 },
          },
        ]),
    );
    return Response.json(url.pathname.includes('crypto') ? { snapshots: quotes } : quotes);
  });
  const first = await fetchQuotes(now);
  assert.equal(Object.keys(first.quotes).length, assets.length);
  assert.equal(calls.mock.callCount(), 2);
  assert.equal(first.quotes.NVDA.ask, 100100000);
  crossed = true;
  const next = await fetchQuotes(now + 1000, first);
  assert.ok(next.quotes.NVDA.stale);
  assert.ok(!next.quotes.BTC.stale);
  const late = await fetchQuotes(now + 40000, next);
  assert.ok(late.quotes.BTC.stale);
});
