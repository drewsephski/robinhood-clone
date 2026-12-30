import assert from 'node:assert/strict';
import { test } from 'node:test';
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
