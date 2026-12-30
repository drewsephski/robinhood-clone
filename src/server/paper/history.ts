import { sql } from 'drizzle-orm';
import { db, type Tx } from './db.ts';
import { DAY, startOfDay } from './calendar.ts';
import { equity } from '../../trading/engine.ts';
import type { Candle, Frame, Point, State, Ticket, Transaction } from '../../trading/types.ts';
import type { Period } from '../../trading/catalog.ts';

export function since(range: Period, now: number, crypto = false) {
  if (range === '1D') return crypto ? Math.floor(now / DAY) * DAY : startOfDay(now);
  if (range === 'ALL') return 0;
  const d = new Date(now);
  if (range === 'YTD')
    return Date.UTC(
      new Date(crypto ? now : startOfDay(now)).getUTCFullYear(),
      0,
      1,
      crypto ? 0 : 5,
    );
  if (range === '1W') return now - 7 * DAY;
  const date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - { '1M': 1, '3M': 3, '1Y': 12 }[range]);
  const end = new Date(d);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(date, end.getUTCDate()));
  return d.getTime();
}

export async function snapshot(tx: Tx, id: string, s: State, f: Frame, now: number, flow = 0) {
  const value = equity(s, f.quotes);
  const [prev] = await tx.execute<{ value: string; performance: number }>(
    sql`select value,performance from valuation where account=${id} order by time desc,id desc limit 1`,
  );
  const performance = prev
    ? prev.performance * (Number(prev.value) ? (value - flow) / Number(prev.value) : 1)
    : 1;
  await tx.execute(
    sql`insert into valuation(account,time,value,flow,benchmark,performance) values(${id},${now},${value},${flow},${f.quotes.VOO.last},${performance})`,
  );
}
export async function timeline(id: string, start: number) {
  // Compute returns before downsampling so a transfer between visible points is preserved.
  return db.execute<Point>(sql`with samples as (
 (select * from valuation where account=${id} and time<${start} order by time desc,id desc limit 1)
 union all select * from valuation where account=${id} and time>=${start}
 ), ranked as (select *,ntile(180) over(order by time,id) as bucket,row_number() over(order by time,id) as n,sum(flow) over(order by time,id) as net from samples)
 select distinct on (bucket) time::float8,value::float8,benchmark::float8,net::float8 as flow,performance from ranked
 order by bucket,(n=1) desc,time desc,id desc`);
}
export async function candles(symbol: string, source: string, start: number) {
  return db.execute<Candle>(sql`with ranked as (
 select *,ntile(160) over(order by time) as bucket from market_bar where source=${source} and symbol=${symbol} and time>=${start}
 )
 select min(time)::float8 as time,(array_agg(open order by time))[1]::float8 as open,max(high)::float8 as high,min(low)::float8 as low,
 (array_agg(close order by time desc))[1]::float8 as close,sum(volume)::float8 as volume
 from ranked group by bucket order by bucket`);
}
export async function history(tx: Tx | typeof db, id: string, offset = 0, orderId?: string) {
  const orders = await tx.execute<{ ticket: Ticket }>(
    sql`select ticket from paper_order where account=${id} order by created desc,id desc limit 25 offset ${offset}`,
  );
  const transactions = await tx.execute<Transaction>(
    sql`select id::float8,time::float8,kind,cash::float8,inventory::float8,income::float8,capital::float8,units::float8,symbol,price::float8,order_id as "orderId" from journal where account=${id} ${orderId ? sql`and order_id=${orderId}` : sql``} order by id desc limit 25 offset ${offset}`,
  );
  return { orders: orders.map((o) => o.ticket), transactions };
}
