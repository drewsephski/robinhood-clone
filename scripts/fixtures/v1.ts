// Frozen device-side writer used only to construct legacy migration cases.
import type { Asset } from '../../src/trading/catalog.ts';
import type { Book, Order, Position } from '../../src/trading/types.ts';
const scale = 100_000_000;
export const shares = (units: number) => units / scale;
export const formatShares = (units: number) =>
  shares(units).toLocaleString('en-US', { maximumFractionDigits: 8 });
export const cents = (value: number) => Math.round(value * 100);
export const mark = (asset: Asset, units: number) => Math.round(shares(units) * cents(asset.price));
const unitsFor = (asset: Asset, amount: number) =>
  Math.round((amount / cents(asset.price)) * scale);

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
