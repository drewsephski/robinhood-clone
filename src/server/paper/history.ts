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
  // Account lock protects the predecessor. Keep its read and insertion
  // in one statement. Only the chart index uses floating point.
  await tx.execute(sql`insert into valuation(account,time,value,flow,benchmark,performance)
    values(${id},${now},${value},${flow},${f.quotes.VOO.last},coalesce((
      select performance * case when value=0 then 1::float8
        else ${value - flow}::float8/value end
      from valuation where account=${id} order by time desc,id desc limit 1
    ),1))`);
}
export async function timeline(id: string, start: number) {
  // A full year contains >500k minute marks. Seek into the timeline index at
  // evenly spaced boundaries instead of sorting every mark on each chart load.
  // Short histories retain every event, even when timestamps collide.
  return db.execute<Point>(sql`with first_mark as (
    (select * from valuation where account=${id} and time<${start} order by time desc,id desc limit 1)
    union all
    (select * from valuation where account=${id} and time>=${start} order by time,id limit 1)
    order by time,id limit 1
  ), head as materialized (
    select v.* from valuation v where account=${id} and time>=(select time from first_mark)
      and (time,id)>=(select time,id from first_mark) order by time,id limit 181
  ), bounds as (
    select time as lo,(select time from valuation where account=${id} order by time desc,id desc limit 1) as hi
    from first_mark where (select count(*) from head)>180
  ), samples as (
    select * from head where (select count(*) from head)<=180
    union select * from first_mark
    union select v.* from bounds cross join generate_series(1,179) n
      cross join lateral (select * from valuation where account=${id} and time<=lo+((hi-lo)*n)/179
        order by time desc,id desc limit 1) v
  ), points as (
    select *,lag(time,1,-1::bigint) over w as prev_time,lag(id,1,-1::bigint) over w as prev_id
      from samples window w as (order by time,id)
  )
  select p.time::float8,p.value::float8,p.benchmark::float8,p.performance,
    sum(coalesce(f.delta,0)) over(order by p.time,p.id)::float8 as flow
  from points p cross join lateral (
    select sum(flow) as delta from valuation where account=${id} and flow<>0
    and (time,id)>(p.prev_time,p.prev_id) and (time,id)<=(p.time,p.id)
  ) f order by p.time,p.id`);
}
export async function candles(
  symbol: string,
  source: string,
  start: number,
  end = Number.MAX_SAFE_INTEGER,
) {
  return db.execute<Candle>(sql`with ranked as (
 select *,ntile(160) over(order by time) as bucket from market_bar where source=${source} and symbol=${symbol} and time>=${start} and time<=${end}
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
