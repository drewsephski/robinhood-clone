import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { join } from 'node:path';
import { homedir } from 'node:os';

function connect() {
  const url = process.env.PAPER_DATABASE_URL;
  if (!url && process.env.NODE_ENV === 'production') throw Error('Set PAPER_DATABASE_URL');
  const options = { max: 8, connect_timeout: 5, idle_timeout: 30, prepare: false };
  return url
    ? postgres(url, options)
    : postgres({
        ...options,
        host: join(homedir(), '.local', 'share', 'summit-pg'),
        port: 55436,
        user: 'paper',
        database: 'postgres',
      });
}
const runtime = globalThis as typeof globalThis & { paperSql?: ReturnType<typeof connect> };
export const client = (runtime.paperSql ??= connect());
export const db = drizzle(client);
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
