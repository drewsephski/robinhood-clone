import { accounts, assets, total, type Account, type Asset } from './market.ts';

export type Side = 'Buy' | 'Sell';
export type Mode = 'Dollars' | 'Shares';
export type Order = { side: Side; mode: Mode; input: string };
export type Position = { units: number; cost: number };
type Fill = { symbol: string; side: Side; units: number; amount: number; time: number };
export type Book = {
  cash: number;
  positions: Record<string, Position>;
  recent: Fill[];
  revision: number;
};

// Store money in cents and fractional shares in hundred-millionths. Prices stay
// fixed, so a fill moves value between cash and holdings without changing equity.
const scale = 100_000_000;
export const shares = (units: number) => units / scale;
export const formatShares = (units: number) =>
  shares(units).toLocaleString('en-US', { maximumFractionDigits: 8 });
export const cents = (value: number) => Math.round(value * 100);
export const mark = (asset: Asset, units: number) => Math.round(shares(units) * cents(asset.price));
const unitsFor = (asset: Asset, amount: number) =>
  Math.round((amount / cents(asset.price)) * scale);

export function initialBook(account: Account): Book {
  const { cash, positions } = accounts[account];
  const book: Book = { cash: cents(cash), positions: {}, recent: [], revision: 0 };
  for (const [symbol, value] of Object.entries(positions)) {
    const asset = assets.find((a) => a.ticker === symbol)!;
    book.positions[symbol] = {
      units: unitsFor(asset, cents(value)),
      cost: cents(value * (asset.change < 0 ? 1.08 : 0.84)),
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

type Review =
  { error: string } | { amount: number; units: number; cashAfter: number; next: Position | null };

export function review(book: Book, asset: Asset, order: Order): Review {
  const { side, mode, input } = order;
  const selling = side === 'Sell';
  const held = book.positions[asset.ticker] ?? { units: 0, cost: 0 };
  if (selling && !held.units) return { error: 'You don’t own any ' + asset.ticker + ' to sell.' };
  const value = input.trim().replace(/^\./, '0.');
  const dollars = mode === 'Dollars';
  const pattern = dollars ? /^\d{1,10}(\.\d{0,2})?$/ : /^\d{1,10}(\.\d{0,8})?$/;
  if (!pattern.test(value) || Number(value) <= 0) {
    return {
      error: dollars
        ? 'Enter a positive amount with up to 2 decimal places.'
        : 'Enter a positive quantity with up to 8 decimal places.',
    };
  }
  const current = mark(asset, held.units);
  const requested = cents(Number(value));
  if (dollars && selling && requested > current)
    return { error: 'You can’t sell more than you own.' };
  const units = dollars ? unitsFor(asset, requested) : Math.round(Number(value) * scale);
  if (!Number.isSafeInteger(units)) return { error: 'Enter a smaller quantity.' };
  if (!dollars && selling && units > held.units)
    return { error: 'You can’t sell more than you own.' };
  if (!mark(asset, units)) return { error: 'The minimum order is $0.01.' };
  let after = held.units + (selling ? -units : units);
  // Offset accumulated fractional rounding only when it changes the requested cents.
  if (dollars) {
    const target = current + (selling ? -requested : requested);
    if (!target || mark(asset, after) !== target) after = unitsFor(asset, target);
  }
  const remaining = mark(asset, after);
  const amount = Math.abs(remaining - current);
  if (!amount) return { error: 'The minimum order is $0.01.' };
  if (after && !remaining)
    return { error: 'Use Sell all to close this position or leave at least $0.01.' };
  if (!selling && amount > book.cash)
    return { error: 'Not enough buying power. Enter a smaller order.' };
  const cost = selling ? Math.round(held.cost * (after / held.units)) : held.cost + amount;
  return {
    amount,
    units: Math.abs(after - held.units),
    cashAfter: book.cash + (selling ? amount : -amount),
    next: remaining ? { units: after, cost } : null,
  };
}

export function fillOrder(book: Book, asset: Asset, order: Order, time: number): Book {
  const quote = review(book, asset, order);
  if ('error' in quote) throw new Error(quote.error);
  const positions = { ...book.positions };
  if (quote.next) positions[asset.ticker] = quote.next;
  else delete positions[asset.ticker];
  const fill = {
    symbol: asset.ticker,
    side: order.side,
    units: quote.units,
    amount: quote.amount,
    time,
  };
  return {
    cash: quote.cashAfter,
    positions,
    revision: book.revision + 1,
    recent: [fill, ...book.recent].slice(0, 8),
  };
}
