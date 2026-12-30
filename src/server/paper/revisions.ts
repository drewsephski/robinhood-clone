import { sql } from 'drizzle-orm';
import { db } from './db.ts';

// Collect concurrent SSE readers into one query, with a fresh result each
// tick. Only the caller's authenticated account revision leaves this module.
type Reader = { id: string; resolve: (value: number) => void; reject: (reason: unknown) => void };
let waiting: Reader[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

async function flush() {
  clearTimeout(timer);
  timer = undefined;
  const batch = waiting;
  waiting = [];
  try {
    const ids = [...new Set(batch.map((reader) => reader.id))];
    const rows = await db.execute<{ id: string; revision: number }>(sql`
      select id,state->'revision' as revision from paper_account
      where id in (${sql.join(
        ids.map((id) => sql`${id}`),
        sql`,`,
      )})`);
    const values = new Map(rows.map((r) => [r.id, r.revision]));
    for (const reader of batch) {
      const value = values.get(reader.id);
      if (value === undefined) reader.reject(Error('Account unavailable'));
      else reader.resolve(value);
    }
  } catch (error) {
    for (const reader of batch) reader.reject(error);
  }
}

export function revision(id: string) {
  return new Promise<number>((resolve, reject) => {
    waiting.push({ id, resolve, reject });
    if (waiting.length >= 256) void flush();
    else timer ??= setTimeout(flush, 16);
  });
}
