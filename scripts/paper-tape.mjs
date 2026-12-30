// Export only locally simulated minute closes. Never export licensed provider data.
import { writeFileSync } from 'node:fs';
import { client } from '../src/server/paper/db.ts';
import { assets } from '../src/trading/catalog.ts';
try {
  const file = process.argv[2];
  if (!file) throw Error('Pass a new JSON file path outside the project.');
  const rows = await client`
 select time::float8 as time,jsonb_object_agg(symbol,close/1000000.0) as prices,
 jsonb_object_agg(symbol,volume) as volumes
 from market_bar where source='simulated' and time<${Math.floor(Date.now() / 60000) * 60000}
 group by time having count(*)=${assets.length} order by time desc limit 1440`;
  if (rows.length < 2) throw Error('Record two full simulated minutes before export.');
  writeFileSync(file, JSON.stringify(rows.reverse()), { flag: 'wx', mode: 0o600 });
  console.log('Recorded', rows.length, 'minute closes');
} finally {
  await client.end();
}
