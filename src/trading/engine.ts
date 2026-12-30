import { factor, parseDecimal, ratio, safe, settle, unitsFor, valueOf } from './math.ts';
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
  if (
    safe(safe(s.cash) + basis(s)) !== safe(safe(s.capital) + safe(s.realized)) ||
    safe(buyingPower(s)) < 0
  )
    throw Error('Unbalanced account');
  for (const r of Object.values(s.rounding ?? {}))
    if (safe(r) < -factor / 2 || r >= factor / 2) throw Error('Invalid settlement carry');
  for (const p of Object.values(s.positions))
    if (safe(p.units) <= 0 || safe(p.cost) < 0) throw Error('Invalid lot');
  const reserved = new Map<string, number>();
  const ids = new Set<string>();
  for (const o of s.pending) {
    if (
      !active(o) ||
      ids.has(o.id) ||
      safe(o.remaining) <= 0 ||
      safe(o.reserve) < 0 ||
      safe(o.budget) < 0 ||
      (o.side === 'Sell' && o.reserve !== 0) ||
      (o.mode === 'Dollars' && o.side === 'Buy' && (!o.budget || o.reserve !== o.budget))
    )
      throw Error('Invalid reservation');
    ids.add(o.id);
    if (o.side === 'Sell') {
      const used = safe((reserved.get(o.symbol) ?? 0) + o.remaining);
      if (used > (s.positions[o.symbol]?.units ?? 0)) throw Error('Oversold position');
      reserved.set(o.symbol, used);
    }
  }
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
    (amount > 0 && s.cash + amount > 1_000_000_000)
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

// Subtract prior sub-cent charges before sizing the next slice. Cap the
// conversion before Number(), including for a sudden favorable price gap.
function budgetUnits(budget: number, price: number, carry: number) {
  const units = (BigInt(budget) * BigInt(factor) - BigInt(carry)) / BigInt(price);
  return units > 1_000_000_000_000_000n ? 1_000_000_000_000_000 : safe(units);
}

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
  const residual = s.rounding?.[r.side] ?? 0;
  const max = settle(held, price, residual).cents;
  if (!buy && dollars && requested > max)
    return { error: 'You can’t sell more than your available position.' };
  if (!buy && !dollars && requested < held && !valueOf(held - requested, market))
    return { error: 'Use Sell all or leave at least $0.01.' };
  if (dollars && BigInt(requested) * BigInt(factor) > 1_000_000_000_000_000n * BigInt(price))
    return { error: 'Enter a smaller quantity.' };
  const units = dollars
    ? !buy && requested === max
      ? held
      : buy
        ? budgetUnits(requested, price, residual)
        : unitsFor(requested, price)
    : requested;
  if (!buy && units > held) return { error: 'Not enough unreserved shares.' };
  if (units > 1_000_000_000_000_000) return { error: 'Enter a smaller quantity.' };
  if (!dollars && BigInt(units) * BigInt(price) > 10n ** 21n)
    return { error: 'Order exceeds $10 million.' };
  const amount = dollars && buy ? requested : settle(units, price, residual).cents;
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
  const lane = o.symbol + ':' + o.side;
  const used = s.liquidityUsed?.[lane];
  if (used && used.tick > q.time) return;
  const consumed = used?.tick === q.time ? used.units : 0;
  const capacity = f.liquidity - consumed;
  if (capacity <= 0) return;
  const buy = o.side === 'Buy';
  const price = execution(buy, q, f.slippage);
  if (o.limit && (buy ? price > o.price : price < o.price)) return;
  // Include any pre-upgrade ticket carry exactly once.
  const carry = (s.rounding?.[o.side] ?? 0) + (o.residual ?? 0);
  const desired = o.budget ? budgetUnits(o.budget, price, carry) : o.remaining;
  const units = Math.min(desired, capacity);
  const payment = settle(units, price, carry);
  const amount = payment.cents;
  const p = s.positions[o.symbol] ?? { units: 0, cost: 0 };
  if (
    !units ||
    amount < 0 ||
    (!amount && !o.filled && units === desired) ||
    (o.budget && amount > o.budget) ||
    (!buy && units > p.units) ||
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
  (s.rounding ??= {})[o.side] = payment.residual;
  delete o.residual;
  (s.liquidityUsed ??= {})[lane] = { tick: q.time, units: consumed + units };
  o.tick = q.time;
  o.filled += units;
  o.amount += amount;
  if (o.budget) {
    o.budget -= amount;
    o.remaining = units < desired ? budgetUnits(o.budget, price, payment.residual) : 0;
  } else o.remaining = desired - units;
  const nextReserve = buy ? o.budget || settle(o.remaining, o.price, payment.residual).cents : 0;
  const free = buyingPower(s) + o.reserve;
  o.reserve = nextReserve;
  if (!o.remaining) {
    o.budget = 0;
    transition(s, o, 'Filled', now);
  } else if (nextReserve > free)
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
