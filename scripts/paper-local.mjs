// Private Unix socket, no TCP listener and no changes to system clusters.
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const folder = join(homedir(), '.local', 'share', 'summit-pg');
const data = join(folder, 'data');
const run = (program, ...args) => execFileSync(program, args, { stdio: 'inherit' });
mkdirSync(folder, { recursive: true, mode: 0o700 });
chmodSync(folder, 0o700);
if (process.argv.includes('--stop')) run('pg_ctl', '-D', data, 'stop');
else {
  if (!existsSync(join(data, 'PG_VERSION')))
    run(
      'initdb',
      '-U',
      'paper',
      '-D',
      data,
      '--auth-local=trust',
      '--auth-host=reject',
      '-E',
      'UTF8',
      '--locale=C',
    );
  if (!existsSync(join(data, 'postmaster.pid')))
    run(
      'pg_ctl',
      '-D',
      data,
      '-l',
      join(folder, 'server.log'),
      '-o',
      "-h '' -k '" + folder + "' -p 55436",
      'start',
    );
}
