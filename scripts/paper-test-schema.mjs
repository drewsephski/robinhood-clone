import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { assets } from '../src/components/investing/market.ts';

// Deliberately ignore PAPER_DATABASE_URL. Tests only run on the private helper cluster.
export async function isolated(t, debug = false) {
  const schema = 'paper_test_' + process.pid;
  const options = {
    host: join(homedir(), '.local', 'share', 'summit-pg'),
    port: 55436,
    user: 'paper',
    database: 'postgres',
    connection: { search_path: schema, application_name: schema },
  };
  const sql = postgres({ ...options, debug, prepare: false, max: 8, onnotice: () => {} });
  await sql`create schema ${sql(schema)}`;
  t.after(async () => {
    await sql`drop schema ${sql(schema)} cascade`;
    await sql.end();
  });
  for (const file of readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await sql.unsafe(readFileSync('migrations/' + file, 'utf8'));
  for (const a of assets)
    await sql`insert into instrument values(${a.ticker},${a.name},${!!a.crypto},1)`;
  globalThis.paperSql = sql;
  return { sql, options };
}
