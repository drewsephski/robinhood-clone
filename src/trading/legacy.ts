import { accounts, assets, total, type Account, type Asset } from './catalog.ts';
import type { Book } from './types.ts';
import { parseDecimal, ratio, SCALE } from './math.ts';
export const cents = (n: number) => parseDecimal(n.toFixed(2), 2);
export const mark = (asset: Asset, units: number) => ratio(units, cents(asset.price), SCALE);
const unitsFor = (asset: Asset, amount: number) => ratio(amount, SCALE, cents(asset.price));
export function initialBook(account: Account): Book {
  const { cash, positions } = accounts[account];
  const book: Book = { cash: cents(cash), positions: {}, recent: [], revision: 0 };
  for (const [symbol, value] of Object.entries(positions)) {
    const asset = assets.find((a) => a.ticker === symbol)!;
    book.positions[symbol] = {
      units: unitsFor(asset, cents(value)),
      cost: ratio(cents(value), asset.change < 0 ? 108 : 84, 100),
    };
  }
  return book;
}

function valid(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function restoreBook(account: Account, saved: string | null): Book {
  if (!saved) return initialBook(account);
  const book: Book = JSON.parse(saved);
  if (
    !valid(book.cash) ||
    !valid(book.revision) ||
    !Array.isArray(book.recent) ||
    !book.positions ||
    Array.isArray(book.positions) ||
    typeof book.positions !== 'object'
  )
    throw new Error('Invalid portfolio');
  let equity = book.cash;
  for (const [symbol, lot] of Object.entries(book.positions)) {
    const asset = assets.find((a) => a.ticker === symbol);
    if (
      !asset ||
      !!asset.crypto !== (account === 'Crypto') ||
      !valid(lot.units) ||
      !mark(asset, lot.units) ||
      !valid(lot.cost)
    )
      throw new Error('Invalid position');
    equity += mark(asset, lot.units);
  }
  if (
    book.recent.length > 8 ||
    equity !== cents(total(account)) ||
    !book.recent.every(
      (fill) =>
        assets.some((a) => a.ticker === fill.symbol && !!a.crypto === (account === 'Crypto')) &&
        ['Buy', 'Sell'].includes(fill.side) &&
        valid(fill.amount) &&
        valid(fill.units) &&
        valid(fill.time),
    )
  )
    throw new Error('Invalid history');
  return book;
}
