import { readFileSync, readdirSync } from 'node:fs';
import { client } from '../src/server/paper/db.ts';
import { assets } from '../src/trading/catalog.ts';
import { micros } from '../src/trading/math.ts';

try {
  await client.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(743201)`;
    await tx`create table if not exists paper_migration(name text primary key, applied timestamptz default now())`;
    for (const file of readdirSync('migrations')
      .filter((x) => x.endsWith('.sql'))
      .sort()) {
      if ((await tx`select 1 from paper_migration where name=${file}`).length) continue;
      await tx.unsafe(readFileSync('migrations/' + file, 'utf8'));
      await tx`insert into paper_migration(name) values(${file})`;
      console.log('Applied', file);
    }
    for (const a of assets)
      await tx`insert into instrument values(${a.ticker},${a.name},${!!a.crypto},${micros(a.price)}) on conflict(symbol) do nothing`;
  });
} finally {
  await client.end();
}
