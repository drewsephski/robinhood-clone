import { isAbsolute } from 'node:path';
import { readdirSync } from 'node:fs';

export class ConfigurationError extends Error {}

function requireSetting(condition, message) {
  if (!condition) throw new ConfigurationError(message);
}

export function settings(service, env, { railwayEdge = false } = {}) {
  const { PAPER_DATABASE_URL: url, PAPER_MODE: mode = 'simulated' } = env;
  requireSetting(['simulated', 'replay', 'alpaca'].includes(mode), 'Invalid PAPER_MODE');
  requireSetting(
    !env.PAPER_ALWAYS_OPEN || env.PAPER_ALWAYS_OPEN === '0',
    'Disable PAPER_ALWAYS_OPEN',
  );
  // Never include the URL in an error. Unix sockets stay local, TCP verifies
  // the certificate and hostname. Avoid ambiguous driver URL overrides.
  const db = URL.parse(url);
  const socket =
    db?.searchParams.get('host')?.startsWith('/') &&
    db.hostname === 'localhost' &&
    !db.searchParams.get('host').includes(',');
  requireSetting(
    db &&
      ['postgres:', 'postgresql:'].includes(db.protocol) &&
      db.username &&
      db.pathname.length > 1 &&
      !db.hash &&
      [...db.searchParams.keys()].every(
        (k) =>
          (socket ? ['host', 'port'] : ['sslmode', 'sslrootcert']).includes(k) &&
          db.searchParams.getAll(k).length === 1,
      ) &&
      (socket || (db.hostname && db.searchParams.get('sslmode') === 'verify-full')),
    'Set PAPER_DATABASE_URL with a named role and private socket or sslmode=verify-full',
  );
  if (service === 'worker') {
    requireSetting(!env.BETTER_AUTH_SECRET, 'Keep auth secrets out of the worker');
    if (mode === 'alpaca')
      requireSetting(
        env.PAPER_DATA_AUTHORIZED === 'yes' && env.PAPER_DATA_KEY && env.PAPER_DATA_SECRET,
        'Data authorization missing',
      );
    if (mode === 'replay') requireSetting(env.PAPER_REPLAY_FILE, 'Missing replay file');
    return { mode };
  }
  const origin = URL.parse(env.BETTER_AUTH_URL);
  requireSetting(
    origin?.protocol === 'https:' && origin.origin === env.BETTER_AUTH_URL,
    'Set BETTER_AUTH_URL to the exact HTTPS origin',
  );
  const secret = env.BETTER_AUTH_SECRET ?? '';
  requireSetting(
    secret.length >= 32 &&
      new Set(secret).size >= 10 &&
      !/change.?me|placeholder|example/i.test(secret),
    'Set a strong random BETTER_AUTH_SECRET',
  );
  requireSetting(
    !env.PAPER_DATA_SECRET && !env.PAPER_DATA_KEY,
    'Keep provider credentials out of the API',
  );
  requireSetting(
    isAbsolute(env.SUMMIT_DATA_DIR ?? ''),
    'Set an absolute persistent SUMMIT_DATA_DIR',
  );
  requireSetting(
    railwayEdge || (env.TLS_CERT_FILE && env.TLS_KEY_FILE),
    'Set TLS certificate and key paths',
  );
  const port = Number(env.PORT ?? 8443);
  requireSetting(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid PORT');
  return { mode, origin, port, host: env.BIND_ADDRESS ?? '127.0.0.1' };
}

export async function database(service) {
  process.env.NODE_ENV = 'production';
  process.env.PAPER_RUNTIME = service;
  const { client } = await import('../../src/server/paper/db.ts');
  const [{ safe }] = await client`
    select not (rolsuper or rolcreaterole or rolcreatedb or rolreplication or rolbypassrls)
      and current_schema() = 'public'
      and not has_schema_privilege('public','CREATE')
      and not has_table_privilege('journal','UPDATE,DELETE,TRUNCATE')
      and not has_table_privilege('paper_migration','INSERT,UPDATE,DELETE,TRUNCATE')
      and not has_column_privilege('paper_account','owner','UPDATE')
      and has_column_privilege('paper_account','state','UPDATE')
      and has_table_privilege('journal','INSERT')
      and has_table_privilege('market_frame','UPDATE') = ${service === 'worker'}
      and has_table_privilege('paper_command','INSERT') = ${service === 'api'}
      as safe from pg_roles where rolname=current_user`;
  requireSetting(safe, 'Unsafe or incorrect database grants');
  const applied = (await client`select name from paper_migration order by name`).map(
    (row) => row.name,
  );
  const expected = readdirSync('migrations')
    .filter((name) => name.endsWith('.sql'))
    .sort();
  requireSetting(
    JSON.stringify(applied) === JSON.stringify(expected),
    'Database migration mismatch',
  );
  return client;
}
