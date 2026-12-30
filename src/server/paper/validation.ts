import { z } from 'zod';
import { assets, accounts, type Account } from '../../trading/catalog.ts';
import { restoreBook, initialBook } from '../../trading/legacy.ts';
import { basis } from '../../trading/engine.ts';
import { parseDecimal } from '../../trading/math.ts';
import type { State } from '../../trading/types.ts';

export class Invalid extends Error {}
export const accountSchema = z.enum(Object.keys(accounts) as Account[]);
const symbol = z.string().refine((s) => assets.some((a) => a.ticker === s));
const input = z
  .string()
  .max(24)
  .trim()
  .regex(/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/);
const key = z.string().regex(/^[a-zA-Z0-9-]{12,80}$/);
const order = z.object({
  side: z.enum(['Buy', 'Sell']),
  mode: z.enum(['Dollars', 'Shares']),
  input,
  symbol,
  limit: z.union([input, z.literal('')]),
  tif: z.enum(['Day', 'GTC']),
});
const command = z.discriminatedUnion('type', [
  z.object({ type: z.literal('order'), order }),
  z.object({ type: z.literal('cancel'), id: z.string().regex(/^[a-zA-Z0-9-]{12,110}$/) }),
  z.object({ type: z.literal('remove'), id: key }),
  z.object({ type: z.literal('deposit'), input }),
  z.object({ type: z.literal('withdraw'), input }),
  z.object({
    type: z.literal('rule'),
    symbol,
    input,
    kind: z.enum(['Daily', 'Weekly', 'Above', 'Below']),
  }),
]);
export const bodySchema = z.object({
  account: accountSchema,
  compact: z.boolean().optional(),
  legacy: z.string().max(16000).nullable().optional(),
  action: z.object({ key: key.refine((k) => !k.startsWith('schedule-')), command }).optional(),
});
export type Action = NonNullable<z.infer<typeof bodySchema>['action']>;
export function validateSymbol(account: Account, symbol: string) {
  if (!assets.some((a) => a.ticker === symbol && !!a.crypto === (account === 'Crypto')))
    throw new Invalid('Wrong account for this instrument.');
}
export function positive(input: string, places: number) {
  const n = parseDecimal(input, places);
  if (!n || n > (places === 2 ? 100000000 : 1000000000000))
    throw new Invalid('Enter a valid positive amount up to one million.');
  return n;
}

export function seed(account: Account, legacy?: string | null) {
  try {
    // v1 is untrusted input. Pin validation to its frozen catalog, never current quotes.
    const book = legacy ? restoreBook(account, legacy) : initialBook(account);
    const state: State = {
      cash: book.cash,
      positions: {},
      capital: 0,
      realized: 0,
      revision: 1,
      pending: [],
      rules: [],
    };
    for (const [symbol, p] of Object.entries(book.positions)) {
      validateSymbol(account, symbol);
      if (p.cost > 1_000_000_000 || p.units > 1_000_000_000_000_000) throw Error();
      state.positions[symbol] = { units: p.units, cost: p.cost };
    }
    state.capital = book.cash + basis(state);
    const recent = book.recent.map(({ symbol, units, amount, side, time }) => {
      if (!units || !amount || time > Date.now() + 86400000) throw Error();
      return { symbol, units, amount, side, time };
    });
    return { state, recent };
  } catch {
    throw new Invalid('Saved portfolio could not be verified. Your device copy is unchanged.');
  }
}
