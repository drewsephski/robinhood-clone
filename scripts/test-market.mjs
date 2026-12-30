import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  categories,
  headlines,
  movers,
  searchAssets,
  searchNews,
  trending,
} from '../src/components/investing/discover-data.ts';
import { stockData } from '../src/components/investing/stock-data.ts';
import {
  accounts,
  assets,
  periods,
  plot,
  sampleLabel,
  series,
  total,
} from '../src/components/investing/market.ts';

test('investing balance includes buying power and all positions', () => {
  assert.equal(accounts.Investing.cash, 347812.46);
  assert.equal(total('Investing'), 5284739.62);
  for (const [name, { cash, positions }] of Object.entries(accounts)) {
    const open = Object.entries(positions).reduce((amount, [ticker, value]) => {
      const { change } = assets.find((asset) => asset.ticker === ticker);
      return amount + value / (1 + change / 100);
    }, cash);
    assert.equal(series(name, '1D')[0], Math.round(open * 100) / 100);
  }
});

test('each range is reproducible, fits the chart and closes at the quoted value', () => {
  for (const item of [...Object.keys(accounts), ...assets]) {
    for (const period of periods) {
      const values = series(item, period);
      assert.deepEqual(series(item, period), values);
      assert.equal(values.at(-1), typeof item === 'string' ? total(item) : item.price);
      const { points } = plot(values, 320, 200, 32);
      assert.ok(points.every(({ x, y }) => x >= 0 && x <= 320 && y >= 32 && y <= 168));
    }
  }
});

test('scrubbing covers the full simulated session and handles a flat series', () => {
  assert.equal(sampleLabel('1D', 0, 181), '9:30 AM ET');
  assert.equal(sampleLabel('1D', 180, 181), '4:00 PM ET');
  assert.equal(plot([50, 50], 320, 200, 32).path, 'M0.00 100.00 L320.00 100.00');
});

test('discovery uses the same market quotes and briefs as the stock pages', () => {
  assert.deepEqual(new Set(categories.flatMap((c) => c.items)), new Set(assets));
  assert.equal(new Set(trending).size, trending.length);
  for (const stock of trending) {
    assert.ok(assets.includes(stock));
    assert.ok(!stock.crypto);
  }
  for (const { asset, ...story } of headlines) {
    assert.deepEqual(story, stockData(asset).news[0]);
  }
});

test('movers rank by magnitude and separate gaining and losing stocks', () => {
  const all = movers('All');
  const winners = movers('Gainers');
  const losers = movers('Losers');
  assert.deepEqual(
    winners,
    all.filter((a) => a.change > 0),
  );
  assert.deepEqual(
    losers,
    all.filter((a) => a.change < 0),
  );
  assert.equal(all.length, assets.filter((a) => !a.crypto && a.ticker !== 'VOO').length);
  assert.ok(all.every((a, i) => i === 0 || Math.abs(a.change) <= Math.abs(all[i - 1].change)));
  assert.equal(winners[0].ticker, 'NVDA');
  assert.equal(losers[0].ticker, 'GALT');
});

test('search prioritizes symbols, supports names and categories, and handles no matches', () => {
  assert.equal(searchAssets(' $AaPL ')[0].ticker, 'AAPL');
  assert.equal(searchAssets('a')[0].ticker, 'AAPL');
  assert.equal(searchAssets('dutch  bros')[0].ticker, 'BROS');
  assert.deepEqual(
    searchAssets('crypto').map((a) => a.ticker),
    ['BTC', 'ETH', 'SOL'],
  );
  assert.deepEqual(searchAssets('unknownasset'), []);
});

test('news links an exact search and a matching headline back to the original asset', () => {
  for (const asset of assets) {
    const input = '$' + asset.ticker;
    assert.ok(searchNews(input, searchAssets(input)).some((story) => story.asset === asset));
  }
  assert.equal(searchNews('data center capacity', [])[0].asset.ticker, 'NVDA');
});
