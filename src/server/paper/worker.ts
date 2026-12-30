import { sql } from 'drizzle-orm';
import { db } from './db.ts';
import { processAccount } from './accounts.ts';
import { freshness } from './feed.ts';
import type { Frame } from '../../trading/types.ts';

export async function publish(f: Frame, old?: Frame) {
  const time = Math.floor(f.clock / 60000) * 60000;
  const rows = Object.entries(f.quotes)
    .filter(([, q]) => !q.stale)
    .map(([symbol, q]) => {
      const prior = old?.source === f.source ? old.quotes[symbol] : undefined;
      const volume =
        prior && q.volume >= prior.volume
          ? q.volume - prior.volume
          : f.source === 'alpaca'
            ? 0
            : q.volume;
      const bar = prior?.bar?.time === time ? prior.bar : undefined;
      q.bar = {
        time,
        open: bar?.open ?? q.last,
        high: Math.max(q.last, bar?.high ?? q.last),
        low: Math.min(q.last, bar?.low ?? q.last),
        close: q.last,
        volume: (bar?.volume ?? 0) + Math.floor(volume),
      };
      return sql`(${f.source},${symbol},${time},${q.last},${q.last},${q.last},${q.last},${Math.floor(volume)})`;
    });
  await db.transaction(async (tx) => {
    if (rows.length)
      await tx.execute(sql`insert into market_bar as b values ${sql.join(rows, sql`,`)}
     on conflict(source,symbol,time) do update set high=greatest(b.high,excluded.high),low=least(b.low,excluded.low),close=excluded.close,volume=b.volume+excluded.volume`);
    await tx.execute(
      sql`insert into market_frame values(1,${JSON.stringify(f)}::jsonb) on conflict(id) do update set frame=excluded.frame`,
    );
  });
}

export async function work(frame: Frame) {
  const now = Date.now();
  const due = await db.execute<{ id: string }>(
    sql`select id from paper_account where active or sampled<=${now - 60000} order by active desc,id`,
  );
  for (let i = 0; i < due.length; i += 6) {
    freshness(frame, Date.now());
    await Promise.all(
      due.slice(i, i + 6).map(async ({ id }) => {
        try {
          await processAccount(id, frame);
        } catch (e) {
          console.error('Account processing failed', id, e instanceof Error ? e.name : 'error');
        }
      }),
    );
  }
}
