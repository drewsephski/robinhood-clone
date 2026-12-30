import type { Account } from './catalog.ts';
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

export type Quote = {
  last: number;
  bid: number;
  ask: number;
  previous: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  time: number;
  openNow: boolean;
  expires: number;
  stale: boolean;
  spark?: number[];
  bar?: Candle;
};
export type Quotes = Record<string, Quote>;
export type Frame = {
  source: 'simulated' | 'replay' | 'alpaca';
  time: number;
  clock: number;
  quotes: Quotes;
  slippage: number;
  liquidity: number;
  paused?: boolean;
};
export type RequestOrder = Order & { symbol: string; limit: string; tif: 'Day' | 'GTC' };
export type Status = 'Pending' | 'Partial' | 'Filled' | 'Canceled' | 'Expired' | 'Rejected';
export type Ticket = RequestOrder & {
  id: string;
  status: Status;
  reason?: string;
  created: number;
  updated: number;
  price: number;
  expires: number;
  units: number;
  filled: number;
  amount: number;
  remaining: number;
  budget: number;
  reserve: number;
  tick: number;
  residual?: number;
};
export type Entry = {
  kind: 'Opening' | 'Buy' | 'Sell' | 'Deposit' | 'Withdrawal';
  cash: number;
  inventory: number;
  income: number;
  capital: number;
  units: number;
  symbol?: string;
  price?: number;
  orderId?: string;
};
export type Transaction = Entry & { id: number; time: number };
export type Rule = {
  id: string;
  symbol: string;
  kind: 'Above' | 'Below' | 'Daily' | 'Weekly';
  value: number;
  next: number;
  triggered?: number;
};
export type State = {
  cash: number;
  positions: Record<string, Position>;
  realized: number;
  capital: number;
  revision: number;
  pending: Ticket[];
  rules: Rule[];
  // Signed fractional cents carried across settlements, including canceled orders.
  rounding?: Partial<Record<Side, number>>;
  liquidityUsed?: Record<string, { tick: number; units: number }>;
};
export type AccountView = State & {
  account: Account;
  orders: Ticket[];
  transactions: Transaction[];
  imported: boolean;
};
export type Point = {
  time: number;
  value: number;
  benchmark: number;
  flow: number;
  performance: number;
};
export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
export type Command =
  | { type: 'order'; order: RequestOrder }
  | { type: 'cancel' | 'remove'; id: string }
  | { type: 'rule'; symbol: string; kind: Rule['kind']; input: string }
  | { type: 'deposit' | 'withdraw'; input: string };
export type Result = { state: AccountView; receipt?: Ticket };
