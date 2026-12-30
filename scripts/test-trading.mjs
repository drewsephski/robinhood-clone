import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accounts, assets } from '../src/components/investing/market.ts';
import { stockData } from '../src/components/investing/stock-data.ts';
import { cents, fillOrder, mark, review, shares } from './fixtures/v1.ts';
import { initialBook, restoreBook } from '../src/trading/legacy.ts';
import { seed } from '../src/server/paper/validation.ts';
import { simulate } from '../src/server/paper/feed.ts';

const stock = (ticker) => assets.find((a) => a.ticker === ticker);
const buy = (input, mode = 'Dollars') => ({ side: 'Buy', mode, input });
const sell = (input, mode = 'Dollars') => ({ side: 'Sell', mode, input });

test('each detail page has relevant news and its range matches the chart', () => {
  for (const asset of assets) {
    const q = simulate(1798653600000).quotes[asset.ticker];
    const { news, low, high } = stockData(asset, q);
    assert.equal(low, q.low / 1e6);
    assert.equal(high, q.high / 1e6);
    assert.ok(news.length >= 2 && news.every((article) => article.body && article.headline));
  }
});

test('preview is read-only, partial sale prorates basis, and selling all removes the position', () => {
  const asset = stock('LPX');
  const book = initialBook('Investing');
  const order = buy('1.5', 'Shares');
  const preview = review(book, asset, order);
  assert.deepEqual(book, initialBook('Investing'));
  const bought = fillOrder(book, asset, order, 10);
  assert.equal(bought.cash, preview.cashAfter);
  assert.equal(shares(bought.positions.LPX.units), 1.5);
  assert.equal(bought.positions.LPX.cost, 14285);
  const sold = fillOrder(bought, asset, sell('.5', 'Shares'), 11);
  assert.equal(sold.positions.LPX.cost, 9523);
  const flat = fillOrder(sold, asset, sell('95.23'), 12);
  assert.equal(flat.cash, book.cash);
  assert.deepEqual(flat.positions, book.positions);
  assert.equal(flat.revision, 3);
  assert.deepEqual(
    flat.recent.map((o) => o.time),
    [12, 11, 10],
  );
});

test('invalid input, insufficient cash, and overselling cannot fill', () => {
  const book = initialBook('Investing');
  for (const order of [
    buy(''),
    buy('NaN'),
    buy('1e2'),
    buy('0'),
    buy('-1'),
    buy('1.111'),
    buy('0.00000001', 'Shares'),
    buy('1.000000001', 'Shares'),
    buy('347812.47'),
    sell('1578352.46'),
    sell('99999', 'Shares'),
  ]) {
    assert.throws(() => fillOrder(book, stock('NVDA'), order, 1));
  }
  assert.throws(() => fillOrder(book, stock('LPX'), sell('1'), 1));
});

test('dollar trades conserve equity and round-trip through storage for all instruments', () => {
  for (const account of Object.keys(accounts)) {
    for (const asset of assets.filter((a) => !!a.crypto === (account === 'Crypto'))) {
      let book = initialBook(account);
      for (let n = 0; n < 50; n++) {
        const next = fillOrder(book, asset, buy('0.01'), n);
        assert.equal(next.cash, book.cash - 1);
        book = next;
      }
      const max = fillOrder(book, asset, buy((book.cash / 100).toFixed(2)), 51);
      assert.equal(max.cash, 0);
      assert.equal(max.recent.length, 8);
      const value = mark(asset, max.positions[asset.ticker].units);
      const flat = fillOrder(max, asset, sell((value / 100).toFixed(2)), 52);
      assert.equal(flat.cash, value);
      assert.equal(flat.positions[asset.ticker], undefined);
      assert.deepEqual(restoreBook(account, JSON.stringify(flat)), flat);
      assert.deepEqual(seed(account, JSON.stringify(flat)).state.positions, flat.positions);
    }
  }
});

test('storage rejects incompatible or corrupted balances', () => {
  const book = initialBook('Crypto');
  assert.equal(book.cash, cents(accounts.Crypto.cash));
  assert.throws(() => restoreBook('Investing', JSON.stringify(book)));
  assert.throws(() => restoreBook('Crypto', JSON.stringify({ ...book, cash: 0 })));
  assert.throws(() => restoreBook('Crypto', '{'));
});
