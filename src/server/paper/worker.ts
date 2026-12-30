import { sql } from 'drizzle-orm';
import { db } from './db.ts';
import { processAccount } from './accounts.ts';
import { freshness } from './feed.ts';
import { equity } from '../../trading/engine.ts';
import type { Frame, State } from '../../trading/types.ts';

export async function publish(f: Frame, old?: Frame) {
  if (old && f.source !== old.source)
    throw Error('Use a separate market database for each provider');
  if (old && f.clock === old.clock && f.source === 'simulated') return;
  const time = Math.floor(f.clock / 60000) * 60000;
  const rows = Object.entries(f.quotes)
    .filter(([, q]) => !q.stale && !f.paused)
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

// Lock a bounded batch without delaying order processing on busy accounts.
// Fetch the previous mark by index and write the entire batch in two statements.
async function sampleIdle(frame: Frame, now: number) {
  return db.transaction(async (tx) => {
    const rows = await tx.execute<{ id: string; state: State; value: string; performance: number }>(
      sql`select a.id,a.state,v.value,v.performance from paper_account a cross join lateral
      (select value,performance from valuation where account=a.id order by time desc,id desc limit 1) v
      where not active and sampled<=${now - 60000} order by sampled limit 128 for update of a skip locked`,
    );
    if (!rows.length) return 0;
    const values = rows.map((row) => {
      const mark = equity(row.state, frame.quotes);
      const previous = Number(row.value);
      const performance = previous ? row.performance * (mark / previous) : row.performance;
      return sql`(${row.id},${now},${mark},0,${frame.quotes.VOO.last},${performance})`;
    });
    await tx.execute(
      sql`insert into valuation(account,time,value,flow,benchmark,performance) values ${sql.join(values, sql`,`)}`,
    );
    await tx.execute(
      sql`update paper_account set sampled=${now} where id in (${sql.join(
        rows.map((r) => sql`${r.id}`),
        sql`,`,
      )})`,
    );
    return rows.length;
  });
}

export async function work(frame: Frame) {
  const now = Date.now();
  const current = freshness(frame, now);
  let cursor = '0',
    failures = 0;
  for (;;) {
    const due = await db.execute<{
      id: string;
      sampled: string;
      pending: State['pending'];
      rules: State['rules'];
    }>(
      sql`select id,sampled,state->'pending' as pending,state->'rules' as rules from paper_account
        where active and id>${cursor} order by id limit 256`,
    );
    const actionable = due.filter(
      ({ pending, rules, sampled }) =>
        now - Number(sampled) >= 60000 ||
        pending.some((o) => {
          if (o.expires && current.clock >= o.expires) return true;
          const q = current.quotes[o.symbol];
          if (q.stale || !q.openNow || q.time <= o.tick) return false;
          // Slippage can only make this test stricter under the lock.
          return !o.limit || (o.side === 'Buy' ? q.ask <= o.price : q.bid >= o.price);
        }) ||
        rules.some((r) => {
          const q = current.quotes[r.symbol];
          if (r.triggered || now < r.next || q.stale) return false;
          if (r.kind === 'Above') return q.last >= r.value;
          if (r.kind === 'Below') return q.last <= r.value;
          return q.openNow;
        }),
    );
    for (let i = 0; i < actionable.length; i += 6) {
      await Promise.all(
        actionable.slice(i, i + 6).map(async ({ id }) => {
          try {
            await processAccount(id, frame);
          } catch (e) {
            failures++;
            console.error('Account processing failed', id, e instanceof Error ? e.name : 'error');
          }
        }),
      );
    }
    if (due.length < 256) break;
    cursor = due[due.length - 1].id;
  }
  if (failures) throw Error('Unprocessed accounts: ' + failures);
  if (!frame.paused && Object.values(freshness(frame, Date.now()).quotes).some((q) => !q.stale)) {
    // Bound background sampling so large books do not starve the next market tick.
    do {
      if ((await sampleIdle(frame, now)) < 128) break;
    } while (Date.now() - now < 500);
  }
}
