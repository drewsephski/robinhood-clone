// Run while both services are stopped. Never put credentials in process arguments.
// The directory is deliberately exclusive. An incomplete archive has no READY marker.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

const output = process.argv[2];
const { PGHOST, PGDATABASE, PGUSER, PGSSLMODE, SUMMIT_DATA_DIR } = process.env;
if (
  !isAbsolute(output ?? '') ||
  !isAbsolute(SUMMIT_DATA_DIR ?? '') ||
  !PGHOST ||
  !PGDATABASE ||
  !PGUSER ||
  (!(PGHOST.startsWith('/') && !PGHOST.includes(',')) && PGSSLMODE !== 'verify-full')
)
  throw Error(
    'Specify an absolute destination, SUMMIT_DATA_DIR and PGHOST, PGDATABASE, PGUSER with a socket or verified TLS',
  );
process.umask(0o077);
mkdirSync(output, { mode: 0o700 });
const db = new DatabaseSync(join(SUMMIT_DATA_DIR, 'summit.sqlite'), { readOnly: true });
try {
  await backup(db, join(output, 'summit.sqlite'));
} finally {
  db.close();
}
const archive = join(output, 'paper.dump');
execFileSync('pg_dump', [
  '--no-password',
  '--format=custom',
  '--no-privileges',
  '--no-owner',
  '--file',
  archive,
]);
execFileSync('pg_restore', ['--list', archive], { stdio: 'ignore' });
writeFileSync(join(output, 'READY'), new Date().toISOString() + '\n');
console.log('Backup pair written. Keep encrypted off-host and restore-test before relying on it.');
