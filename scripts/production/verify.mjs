// Disposable deployment rehearsal. Never inherit cloud, database or auth settings.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';

const dir = mkdtempSync('/tmp/paper-verify-');
const data = join(dir, 'pg');
const env = {
  PATH: process.env.PATH,
  HOME: dir,
  PGHOST: dir,
  PGUSER: 'owner',
  PGDATABASE: 'postgres',
  PGPORT: '55439',
};
const database = (role) => `postgres://${role}@localhost/postgres?host=${dir}&port=${env.PGPORT}`;
const run = (file, args, vars = {}) =>
  execFileSync(file, args, {
    env: { ...env, ...vars },
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    timeout: 60000,
  });
const admin = (...args) => run('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', ...args]).trim();
const children = new Set();
async function stop(child) {
  if (child.exitCode !== null || child.signalCode) return;
  const exit = once(child, 'exit');
  child.kill('SIGTERM');
  const force = setTimeout(() => child.kill('SIGKILL'), 35000);
  await exit;
  clearTimeout(force);
}
function start(service, vars) {
  const args =
    service === 'beta' ? ['deploy/beta/api.mjs'] : ['scripts/production/start.mjs', service];
  const child = spawn(process.execPath, args, {
    env: { ...env, ...vars },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.add(child);
  child.once('exit', () => children.delete(child));
  child.stderr.on('data', (chunk) => {
    const safe = String(chunk)
      .split('\n')
      .find((line) => line.startsWith('Startup failed'));
    if (safe) child.failure = safe;
  });
  child.stdout.resume();
  return child;
}
async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

let cluster = false;
try {
  run('initdb', [
    '-D',
    data,
    '-U',
    'owner',
    '--auth-host=reject',
    '--auth-local=trust',
    '--locale=C',
    '-E',
    'UTF8',
  ]);
  run('pg_ctl', [
    '-D',
    data,
    '-l',
    join(dir, 'postgres.log'),
    '-o',
    `-h '' -k '${dir}' -p ${env.PGPORT}`,
    '-w',
    'start',
  ]);
  cluster = true;
  const port = await freePort();
  const origin = 'https://127.0.0.1:' + port;
  const cert = join(dir, 'cert.pem'),
    key = join(dir, 'key.pem');
  run('openssl', [
    'req',
    '-x509',
    '-nodes',
    '-newkey',
    'rsa:2048',
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
    '-addext',
    'subjectAltName=IP:127.0.0.1,DNS:localhost',
    '-out',
    cert,
    '-keyout',
    key,
  ]);
  const ca = readFileSync(cert);
  const api = {
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    SUMMIT_DATA_DIR: join(dir, 'auth'),
    PAPER_DATABASE_URL: database('webapp'),
    PORT: String(port),
    TLS_CERT_FILE: cert,
    TLS_KEY_FILE: key,
  };
  const worker = { PAPER_DATABASE_URL: database('market'), PAPER_LIQUIDITY: '1' };
  const owner = { PAPER_DATABASE_URL: database('owner') };
  admin('-c', 'CREATE ROLE webapp LOGIN; CREATE ROLE market LOGIN;');
  for (let i = 0; i < 2; i++) {
    run(process.execPath, ['scripts/migrate-paper.mjs'], owner);
    run(process.execPath, ['scripts/migrate-auth.mjs'], api);
    admin('-v', 'api_role=webapp', '-v', 'worker_role=market', '-f', 'deploy/grants.sql');
  }
  for (const [role, sql] of [
    ['webapp', 'TRUNCATE journal'],
    ['webapp', 'DELETE FROM valuation'],
    ['webapp', 'UPDATE market_frame SET frame=frame'],
    ['market', 'DELETE FROM paper_account'],
    ['market', 'SELECT * FROM paper_command'],
  ]) {
    assert.throws(() => admin('-U', role, '-c', sql), /permission denied/);
  }
  const bad = start('api', { ...api, ...owner });
  assert.equal((await once(bad, 'exit', { signal: AbortSignal.timeout(15000) }))[0], 1);
  assert.match(bad.failure, /database grants/);
  console.log('Migrations repeated. Owner and prohibited runtime privileges rejected.');

  function call(path, headers = {}, body, stream = false) {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const req = request(
        origin + path,
        {
          ca,
          servername: 'localhost',
          agent: false,
          method: payload ? 'POST' : 'GET',
          headers: {
            ...headers,
            ...(payload
              ? { 'content-type': 'application/json', 'content-length': payload.length }
              : {}),
          },
        },
        (res) => {
          let text = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            text += chunk;
            if (stream && text.includes('\n\n')) {
              resolve({ status: res.statusCode, text, headers: res.headers });
              res.destroy();
            }
          });
          res.on('end', () => resolve({ status: res.statusCode, text, headers: res.headers }));
          res.on('error', reject);
        },
      );
      req.setTimeout(8000, () => req.destroy(Error('Request timeout')));
      req.on('error', reject);
      req.end(payload);
    });
  }
  async function waitFor(path, status, child) {
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error(child.failure ?? 'Service failed during ' + path);
      const result = await call(path).catch((error) => {
        if (error.code !== 'ECONNREFUSED') throw error;
      });
      if (result?.status === status) return;
      await sleep(250);
    }
    throw Error('Probe timeout ' + path);
  }
  let web = start('api', api);
  await waitFor('/readyz', 200, web);
  assert.equal((await call('/marketz')).status, 503);
  let feed = start('worker', worker);
  await waitFor('/marketz', 200, feed);
  const duplicate = start('worker', worker);
  assert.equal((await once(duplicate, 'exit', { signal: AbortSignal.timeout(15000) }))[0], 1);
  assert.match(duplicate.failure, /WORKER_ALREADY_RUNNING/);
  const page = await call('/login');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(page.headers['strict-transport-security'], /max-age/);
  assert.ok(!page.text.includes(api.BETTER_AUTH_SECRET));
  const script = page.text.match(/src="(\/_expo\/static\/[^"]+\.js)"/)[1];
  assert.equal((await call(script)).status, 200);
  assert.equal((await call(script + '.map')).status, 404);
  assert.equal((await call('/api/paper', { host: 'wrong.invalid' })).status, 421);
  assert.equal((await call('/api/paper')).status, 401);
  assert.equal((await call('/api/paper', { origin: 'https://wrong.invalid' }, {})).status, 403);
  assert.equal(
    (await call('/api/auth/sign-in/anonymous', { origin }, 'a'.repeat(66000))).status,
    413,
  );
  const login = await call('/api/auth/sign-in/anonymous', { origin }, {});
  assert.equal(login.status, 200);
  const cookies = login.headers['set-cookie'];
  assert.ok(
    cookies.some((s) => /HttpOnly/i.test(s) && /Secure/i.test(s) && /SameSite=Lax/i.test(s)),
  );
  const cookie = cookies.map((s) => s.split(';')[0]).join('; ');
  const headers = { cookie, origin, 'x-paper-user': JSON.parse(login.text).user.id };
  const submit = async (action) => {
    const r = await call('/api/paper', headers, { account: 'Crypto', compact: true, action });
    assert.equal(r.status, 200);
    return JSON.parse(r.text);
  };
  const initial = await submit();
  const order = { side: 'Buy', symbol: 'BTC', mode: 'Dollars', input: '10', limit: '', tif: 'GTC' };
  const buy = { key: 'production-test-buy', command: { type: 'order', order } };
  const receipts = await Promise.all(Array.from({ length: 8 }, () => submit(buy)));
  assert.ok(receipts.every((r) => r.receipt.status === 'Filled'));
  const limit = await submit({
    key: 'production-test-limit',
    command: { type: 'order', order: { ...order, limit: '1' } },
  });
  assert.equal(limit.receipt.status, 'Pending');
  const event = await call('/api/paper?account=Crypto&type=stream', headers, undefined, true);
  assert.equal(JSON.parse(event.text.trim().slice(6)).revision, limit.state.revision);
  console.log('HTTPS, sessions, order retries, reservations and stream passed.');
  await stop(web);
  web = start('api', api);
  await waitFor('/readyz', 200, web);
  assert.equal((await submit()).state.cash, initial.state.cash - 1000);
  await stop(feed);
  await waitFor('/marketz', 503, web);
  assert.equal((await call('/readyz')).status, 200);
  const canceled = await submit({
    key: 'production-cancel',
    command: { type: 'cancel', id: limit.receipt.id },
  });
  assert.equal(canceled.receipt.status, 'Canceled');
  assert.equal(canceled.state.pending.length, 0);
  const stale = await submit({ ...buy, key: 'production-stale-order' });
  assert.equal(stale.receipt.status, 'Rejected');
  feed = start('worker', worker);
  await waitFor('/marketz', 200, feed);
  assert.equal((await submit(buy)).state.cash, initial.state.cash - 1000);
  assert.equal(admin('-c', "select count(*) from journal where kind='Buy'"), '1');
  // Only the worker can finish the remainder on a later quote.
  const sell = await submit({
    key: 'production-sell-eth',
    command: {
      type: 'order',
      order: {
        ...order,
        side: 'Sell',
        symbol: 'ETH',
        mode: 'Shares',
        input: '1.5',
      },
    },
  });
  assert.equal(sell.receipt.status, 'Partial');
  for (let i = 0; i < 24 && (await submit()).state.pending.length; i++) await sleep(400);
  assert.equal(
    admin('-c', "select ticket->>'status' from paper_order where id='production-sell-eth'"),
    'Filled',
  );
  assert.equal(admin('-c', "select count(*) from journal where kind='Sell'"), '2');
  console.log('Worker completed fractional sell on a later quote.');
  assert.equal((await call('/api/auth/sign-out', headers, {})).status, 200);
  assert.equal((await call('/api/paper', headers, { account: 'Crypto' })).status, 401);
  await Promise.all([stop(web), stop(feed)]);
  run(process.execPath, ['scripts/audit-paper.mjs'], owner);
  const snapshot = join(dir, 'snapshot');
  run(process.execPath, ['scripts/production/backup.mjs', snapshot], {
    SUMMIT_DATA_DIR: api.SUMMIT_DATA_DIR,
  });
  assert.ok(readFileSync(join(snapshot, 'READY'), 'utf8'));
  admin('-c', 'CREATE DATABASE recovered');
  run('pg_restore', [
    '--no-owner',
    '--no-privileges',
    '--exit-on-error',
    '-d',
    'recovered',
    join(snapshot, 'paper.dump'),
  ]);
  assert.equal(
    admin('-d', 'recovered', '-c', "select count(*) from journal where kind='Buy'"),
    '1',
  );
  run(process.execPath, ['scripts/audit-paper.mjs'], {
    PAPER_DATABASE_URL: database('owner').replace('/postgres?', '/recovered?'),
  });
  const restored = new DatabaseSync(join(snapshot, 'summit.sqlite'), { readOnly: true });
  assert.equal(restored.prepare('pragma integrity_check').get().integrity_check, 'ok');
  assert.equal(restored.prepare('select count(*) as n from user').get().n, 1);
  restored.close();
  console.log('PostgreSQL and SQLite backups restored and checked.');

  const privateApi = {
    ...api,
    NODE_ENV: 'production',
    SUMMIT_DATA_DIR: join(dir, 'beta'),
    SUMMIT_PRIVATE_BETA: '1',
    BETTER_AUTH_TRUST_PROXY: '1',
  };
  const password = randomBytes(20).toString('hex');
  run(process.execPath, ['scripts/migrate-auth.mjs'], privateApi);
  for (const value of [password, '']) {
    run(process.execPath, ['deploy/beta/seed.mjs'], {
      ...privateApi,
      SUMMIT_SEED: '1',
      SUMMIT_BOOTSTRAP_PASSWORD: value,
    });
  }
  const beta = start('beta', privateApi);
  const post = (path, body, cookie = '', proto = 'https') =>
    fetch(origin.replace('https:', 'http:') + path, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        'x-forwarded-proto': proto,
        'expo-origin': 'summit-preview://',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
  for (let i = 0; i < 60; i++) {
    if (beta.exitCode !== null) throw Error('Beta failed to start');
    if (
      await fetch('http://127.0.0.1:' + port + '/readyz')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(150);
  }
  assert.equal((await post('/api/auth/sign-in/anonymous', {})).status, 404);
  assert.equal((await post('/api/auth/sign-up/email', {})).status, 404);
  assert.equal((await post('/api/auth/sign-in/email', {}, '', 'http')).status, 403);
  const signIn = () => post('/api/auth/sign-in/email', { email: 'owner@summit.invalid', password });
  const welcome = await signIn();
  assert.equal(welcome.status, 200);
  const privateCookie = welcome.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  const user = (await welcome.json()).user;
  assert.equal(
    (await post('/api/auth/update-user', { welcomeDismissed: true }, privateCookie)).status,
    200,
  );
  assert.equal((await post('/api/auth/sign-out', {}, privateCookie)).status, 200);
  const next = (await (await signIn()).json()).user;
  assert.equal(next.id, user.id);
  assert.equal(next.welcomeDismissed, true);
  await stop(beta);
  console.log('Private beta login, onboarding, recovery and endpoint restrictions passed.');
  console.log('Restart, stale-feed rejection, cancellation, sign-out and reconciliation passed.');
} catch (error) {
  // Child errors can include connection arguments. Keep output to local test diagnostics.
  if (error.stderr) throw Error(String(error.stderr).slice(-500));
  throw error;
} finally {
  await Promise.all([...children].map(stop));
  if (cluster) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
  rmSync(dir, { recursive: true, force: true });
}
