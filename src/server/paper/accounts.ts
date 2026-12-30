import { enqueue } from './admission.ts';
import { sql } from 'drizzle-orm';
import type { Account } from '../../trading/catalog.ts';
import {
  buyingPower,
  cancel,
  match,
  opening,
  place,
  reconcile,
  transfer,
} from '../../trading/engine.ts';
import type { Entry, Frame, State, Ticket, Result } from '../../trading/types.ts';
import { db, type Tx } from './db.ts';
import { history, snapshot } from './history.ts';
import { freshness } from './feed.ts';
import { DAY } from './calendar.ts';
import { type Action, Invalid, positive, seed, validateSymbol } from './validation.ts';

export async function latest(tx: Tx | typeof db = db) {
  const [row] = await tx.execute<{ frame: Frame }>(sql`select frame from market_frame where id=1`);
  if (!row) throw Error('Market worker unavailable');
  return freshness(row.frame, Date.now());
}

async function journal(
  tx: Tx,
  id: string,
  entries: Entry[],
  now: number,
  lots?: State['positions'],
) {
  if (!entries.length) return;
  const rows = entries.map(
    (e) => sql`(${id},${now},${e.kind},${e.symbol ?? null},${e.orderId ?? null},${e.price ?? null},
    ${e.units},${e.cash},${e.inventory},${e.income},${e.capital},${lots ? JSON.stringify(lots) : null}::jsonb)`,
  );
  await tx.execute(sql`insert into journal(account,time,kind,symbol,order_id,price,units,cash,inventory,income,capital,lots)
    values ${sql.join(rows, sql`,`)}`);
}
type Row = { id: string; state: State; imported: boolean; sampled: string; name: Account };
async function lock(tx: Tx, owner: string, account: Account, legacy?: string | null) {
  const read = async () =>
    (
      await tx.execute<Row>(
        sql`select * from paper_account where owner=${owner} and name=${account} for update`,
      )
    )[0];
  const existing = await read();
  if (existing) return existing;
  const { state, recent } = seed(account, legacy);
  const [created] = await tx.execute<Row>(
    sql`insert into paper_account(owner,name,state,imported) values(${owner},${account},${JSON.stringify(state)}::jsonb,${!!legacy}) on conflict do nothing returning *`,
  );
  if (!created) return read();
  const f = await latest(tx),
    now = Date.now();
  await journal(tx, created.id, [opening(state)], now, state.positions);
  for (const [i, fill] of recent.entries())
    await tx.execute(
      sql`insert into legacy_fill values(${created.id},${i},${JSON.stringify(fill)}::jsonb)`,
    );
  await snapshot(tx, created.id, state, f, now);
  await tx.execute(sql`update paper_account set sampled=${now} where id=${created.id}`);
  created.sampled = String(now);
  return created;
}

async function persist(
  tx: Tx,
  row: Row,
  f: Frame,
  now: number,
  orders: Ticket[],
  entries: Entry[],
  changed: boolean,
  action?: Action,
) {
  const { state: s, id } = row;
  reconcile(s);
  if (orders.length) {
    const rows = orders.map(
      (o) => sql`(${id},${o.id},${o.symbol},${o.created},${JSON.stringify(o)}::jsonb)`,
    );
    await tx.execute(sql`insert into paper_order(account,id,symbol,created,ticket) values ${sql.join(rows, sql`,`)}
    on conflict(account,id) do update set ticket=excluded.ticket`);
  }
  await journal(tx, id, entries, now);
  const sample =
    entries.length > 0 ||
    (now - Number(row.sampled) >= 60000 &&
      !f.paused &&
      Object.values(f.quotes).some((q) => !q.stale));
  if (sample) await snapshot(tx, id, s, f, now, -entries.reduce((a, e) => a + e.capital, 0));
  if (changed) s.revision++;
  if (!changed && !sample) return;
  const update = sql`update paper_account set state=${JSON.stringify(s)}::jsonb,
    active=${!!s.pending.length || s.rules.some((r) => !r.triggered)},
    sampled=${sample ? now : row.sampled} where id=${id}`;
  if (action) {
    const receipt = orders[0];
    await tx.execute(sql`with changed as (${update} returning id)
      insert into paper_command(account,key,payload,receipt)
      select id,${action.key},${JSON.stringify(action.command)}::jsonb,
        ${receipt ? JSON.stringify(receipt) : null}::jsonb from changed`);
  } else await tx.execute(update);
}

export async function accountRequest(
  owner: string,
  account: Account,
  legacy?: string | null,
  action?: Action,
  compact = false,
): Promise<Result> {
  // A single committed projection is sufficient for a stream refresh.
  // A miss still uses locked, first-writer-wins account initialization.
  if (!action && compact) {
    const [current] = await db.execute<Row>(
      sql`select state,imported from paper_account where owner=${owner} and name=${account}`,
    );
    if (current)
      return {
        state: {
          ...current.state,
          account,
          imported: current.imported,
          orders: [],
          transactions: [],
        },
      };
  }
  const run = () =>
    db.transaction(async (tx) => {
      const row = await lock(tx, owner, account, legacy);
      const { id, state: s } = row;
      let receipt: Ticket | undefined;
      if (action) {
        const { command: c, key } = action;
        const payload = JSON.stringify(c);
        const [prior] = await tx.execute<{ same: boolean; receipt: Ticket }>(
          sql`select payload=${payload}::jsonb as same,receipt from paper_command where account=${id} and key=${key}`,
        );
        if (prior) {
          if (!prior.same) throw new Invalid('This request ID has already been used.');
          receipt = prior.receipt;
        } else {
          const f = await latest(tx),
            now = Math.max(Date.now(), Number(row.sampled)),
            entries: Entry[] = [];
          if (c.type === 'order') {
            validateSymbol(account, c.order.symbol);
            receipt = place(s, c.order, key, f, now);
            if (receipt.status === 'Pending') {
              const fill = match(s, receipt, f, now);
              if (fill) entries.push(fill);
            }
          } else if (c.type === 'cancel') {
            receipt = s.pending.find((o) => o.id === c.id);
            if (!receipt) throw new Invalid('Order is already closed.');
            if (receipt.expires && f.clock >= receipt.expires) match(s, receipt, f, now);
            else cancel(s, receipt, now);
          } else if (c.type === 'rule') {
            validateSymbol(account, c.symbol);
            if (s.rules.length >= 50) throw new Invalid('Remove an alert or schedule first.');
            const recurring = c.kind === 'Daily' || c.kind === 'Weekly';
            const value = positive(c.input, recurring ? 2 : 6);
            s.rules.push({
              id: key,
              symbol: c.symbol,
              kind: c.kind,
              value,
              next: recurring ? now + (c.kind === 'Daily' ? DAY : 7 * DAY) : 0,
            });
          } else if (c.type === 'remove') {
            s.rules = s.rules.filter((r) => r.id !== c.id);
          } else if (c.type === 'deposit' || c.type === 'withdraw') {
            const value = positive(c.input, 2);
            if (c.type === 'withdraw' && value > buyingPower(s))
              throw new Invalid('Not enough available cash.');
            if (c.type === 'deposit' && s.cash + value > 1_000_000_000)
              throw new Invalid('Cash limit exceeded.');
            entries.push(transfer(s, c.type === 'deposit' ? value : -value));
          }
          await persist(tx, row, f, now, receipt ? [receipt] : [], entries, true, action);
        }
      }
      return {
        state: {
          ...s,
          account,
          imported: row.imported,
          ...(compact ? { orders: [], transactions: [] } : await history(tx, id)),
        },
        receipt,
      };
    });
  // Full reads and first opens also lock. Queue them individually so a
  // later read cannot reuse the result of a read ahead of a write.
  // Include the payload so reusing a key for a different command still
  // reaches the database conflict check. Never cache completed responses.
  return enqueue(
    JSON.stringify([owner, account]),
    action ? JSON.stringify([action, compact, legacy]) : Symbol(),
    run,
  );
}

export async function processAccount(id: string, published: Frame, at?: number) {
  return db.transaction(async (tx) => {
    const [row] = await tx.execute<Row>(sql`select * from paper_account where id=${id} for update`);
    const now = Math.max(at ?? Date.now(), Number(row.sampled));
    const frame = freshness(published, now);
    const s = row.state,
      orders: Ticket[] = [],
      entries: Entry[] = [];
    let changed = false;
    for (const r of s.rules) {
      const q = frame.quotes[r.symbol];
      if (q.stale || r.triggered || now < r.next || frame.paused) continue;
      if (r.kind === 'Daily' || r.kind === 'Weekly') {
        if (!q.openNow) continue;
        const interval = r.kind === 'Daily' ? DAY : 7 * DAY;
        const order = place(
          s,
          {
            side: 'Buy',
            symbol: r.symbol,
            mode: 'Dollars',
            input: (r.value / 100).toFixed(2),
            limit: '',
            tif: 'Day',
          },
          'schedule-' + r.id + '-' + r.next,
          frame,
          now,
        );
        orders.push(order);
        r.next += interval * (1 + Math.floor((now - r.next) / interval));
        changed = true;
      } else if (r.kind === 'Above' ? q.last >= r.value : q.last <= r.value) {
        r.triggered = now;
        changed = true;
      }
    }
    for (const o of [...s.pending]) {
      const status = o.status,
        filled = o.filled;
      if (frame.time < o.created && o.created !== now && !(o.expires && frame.clock >= o.expires))
        continue;
      const entry = match(s, o, frame, now);
      if (entry) entries.push(entry);
      if ((status !== o.status || filled !== o.filled) && !orders.includes(o)) orders.push(o);
    }
    await persist(tx, row, frame, now, orders, entries, changed || !!orders.length);
  });
}
