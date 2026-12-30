import { parseDecimal, ratio, safe, settle, unitsFor, valueOf } from './math.ts';
import type { Entry, Frame, Quote, Quotes, RequestOrder, State, Status, Ticket } from './types.ts';

export const buyingPower = (s: State) => s.cash - s.pending.reduce((sum, o) => sum + o.reserve, 0);
export const available = (s: State, symbol: string) =>
  (s.positions[symbol]?.units ?? 0) -
  s.pending.reduce(
    (sum, o) => sum + (o.symbol === symbol && o.side === 'Sell' ? o.remaining : 0),
    0,
  );
export const basis = (s: State) =>
  Object.values(s.positions).reduce((sum, p) => safe(sum + p.cost), 0);
export function equity(s: State, quotes: Quotes) {
  return Object.entries(s.positions).reduce(
    (sum, [symbol, p]) => safe(sum + valueOf(p.units, quotes[symbol].last)),
    s.cash,
  );
}
export function reconcile(s: State) {
  if (safe(s.cash + basis(s)) !== safe(s.capital + s.realized) || safe(buyingPower(s)) < 0)
    throw Error('Unbalanced account');
  for (const p of Object.values(s.positions))
    if (safe(p.units) <= 0 || safe(p.cost) < 0) throw Error('Invalid lot');
  for (const o of s.pending)
    if (available(s, o.symbol) < 0 || o.reserve < 0 || !active(o))
      throw Error('Invalid reservation');
}
export function opening(s: State): Entry {
  return {
    kind: 'Opening',
    units: 0,
    cash: s.cash,
    inventory: basis(s),
    income: 0,
    capital: -s.capital,
  };
}
export function transfer(s: State, amount: number): Entry {
  if (
    !safe(amount) ||
    amount < -buyingPower(s) ||
    Math.abs(amount) > 100_000_000 ||
    s.cash + amount > 1_000_000_000
  )
    throw new Error('Invalid cash transfer');
  s.cash += amount;
  s.capital = safe(s.capital + amount);
  return {
    kind: amount > 0 ? 'Deposit' : 'Withdrawal',
    units: 0,
    cash: amount,
    inventory: 0,
    income: 0,
    capital: -amount,
  };
}
const active = (o: Ticket) => o.status === 'Pending' || o.status === 'Partial';
const execution = (buy: boolean, q: Quote, bps: number) =>
  ratio(buy ? q.ask : q.bid, 10000 + (buy ? bps : -bps), 10000);

export function preview(s: State, r: RequestOrder, q: Quote, slippage: number) {
  const buy = r.side === 'Buy',
    dollars = r.mode === 'Dollars';
  const limit = parseDecimal(r.limit, 6);
  const requested = parseDecimal(r.input, dollars ? 2 : 8);
  if (!requested || requested > (dollars ? 1_000_000_000 : 1_000_000_000_000_000))
    return {
      error: dollars
        ? 'Enter a positive amount with up to 2 decimals.'
        : 'Enter a positive quantity with up to 8 decimals.',
    };
  if (r.limit !== '' && (limit < 10000 || limit > 1_000_000_000_000))
    return { error: 'Enter a limit from $0.01 to $1,000,000.' };
  if (q.stale) return { error: 'Quote unavailable. Waiting for fresh prices.' };
  const market = execution(buy, q, slippage);
  const price = limit || market;
  const held = available(s, r.symbol);
  const max = valueOf(held, price);
  if (!buy && dollars && requested > max)
    return { error: 'You can’t sell more than your available position.' };
  if (!buy && !dollars && requested < held && !valueOf(held - requested, market))
    return { error: 'Use Sell all or leave at least $0.01.' };
  const units = dollars
    ? !buy && requested === max
      ? held
      : unitsFor(requested, price)
    : requested;
  if (!buy && units > held) return { error: 'Not enough unreserved shares.' };
  if (units > 1_000_000_000_000_000) return { error: 'Enter a smaller quantity.' };
  if (BigInt(units) * BigInt(price) > 10n ** 21n) return { error: 'Order exceeds $10 million.' };
  const amount = dollars && buy ? requested : valueOf(units, price);
  if (!amount || !units) return { error: 'The minimum order is $0.01.' };
  if (buy && amount > buyingPower(s)) return { error: 'Not enough buying power.' };
  if (s.pending.length >= 100) return { error: 'Cancel an open order first.' };
  return { units, amount, price, cashAfter: buyingPower(s) - (buy ? amount : 0) };
}

export function place(s: State, r: RequestOrder, id: string, f: Frame, now: number): Ticket {
  const q = f.quotes[r.symbol];
  const check = preview(s, r, q, f.slippage);
  const o: Ticket = {
    ...r,
    id,
    created: now,
    updated: now,
    status: 'Pending',
    price: 0,
    expires: r.tif === 'Day' ? q.expires : 0,
    units: 0,
    filled: 0,
    amount: 0,
    remaining: 0,
    budget: 0,
    reserve: 0,
    tick: 0,
  };
  if ('error' in check) return { ...o, status: 'Rejected', reason: check.error };
  o.units = o.remaining = check.units;
  o.price = check.price;
  if (r.side === 'Buy') {
    o.reserve = check.amount;
    if (r.mode === 'Dollars') o.budget = check.amount;
  }
  s.pending.push(o);
  return o;
}

function transition(s: State, o: Ticket, status: Status, now: number, reason?: string) {
  if (!active(o) || !s.pending.includes(o)) throw Error('Order already closed');
  o.status = status;
  o.updated = now;
  o.reason = reason;
  if (!active(o)) {
    o.reserve = 0;
    s.pending = s.pending.filter((t) => t !== o);
  }
}
export function cancel(s: State, o: Ticket, now: number) {
  transition(s, o, 'Canceled', now);
}

// One slice per quote. Dollar buys spend the remaining budget at each new ask.
// Dollar sells lock a quantity at acceptance so later repricing cannot oversell.
export function match(s: State, o: Ticket, f: Frame, now: number): Entry | undefined {
  if (!active(o) || !s.pending.includes(o)) return;
  const q = f.quotes[o.symbol];
  if (o.expires && f.clock >= o.expires) {
    transition(s, o, 'Expired', now);
    return;
  }
  if (!q.openNow || q.stale || f.paused || q.time <= o.tick) return;
  const buy = o.side === 'Buy';
  const price = execution(buy, q, f.slippage);
  if (o.limit && (buy ? price > o.price : price < o.price)) return;
  const desired = o.budget ? unitsFor(o.budget, price) : o.remaining;
  let units = Math.min(desired, f.liquidity);
  // Avoid a sub-cent remainder that cannot settle independently.
  if (units < desired && !valueOf(desired - units, price)) units = desired;
  const payment = settle(units, price, o.residual);
  const amount = payment.cents;
  const p = s.positions[o.symbol] ?? { units: 0, cost: 0 };
  if (
    !amount ||
    (buy && (amount > o.reserve + buyingPower(s) || p.units + units > 1_000_000_000_000_000))
  ) {
    transition(
      s,
      o,
      o.filled ? 'Canceled' : 'Rejected',
      now,
      'Price moved beyond available funds or precision limits.',
    );
    return;
  }
  const inventory = buy ? amount : -ratio(p.cost, units, p.units);
  const cash = buy ? -amount : amount;
  const income = -cash - inventory;
  p.units += buy ? units : -units;
  p.cost += inventory;
  if (p.units) s.positions[o.symbol] = p;
  else delete s.positions[o.symbol];
  s.cash += cash;
  s.realized -= income;
  if (!o.budget) o.residual = payment.residual;
  o.tick = q.time;
  o.filled += units;
  o.amount += amount;
  if (o.budget) o.budget -= amount;
  o.remaining = o.budget ? unitsFor(o.budget, price) : desired - units;
  const nextReserve = buy ? o.budget || settle(o.remaining, o.price, o.residual).cents : 0;
  const free = buyingPower(s) + o.reserve;
  o.reserve = nextReserve;
  if (!o.remaining) transition(s, o, 'Filled', now);
  else if (nextReserve > free)
    transition(s, o, 'Canceled', now, 'Remaining cost exceeds buying power.');
  else transition(s, o, 'Partial', now);
  return {
    kind: o.side,
    cash,
    inventory,
    income,
    capital: 0,
    symbol: o.symbol,
    units: buy ? units : -units,
    price,
    orderId: o.id,
  };
}
