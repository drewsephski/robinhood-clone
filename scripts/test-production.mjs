import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { settings, ConfigurationError } from './production/config.mjs';
import { admission, checkRequest, setPeer } from './production/http.mjs';

const config = {
  BETTER_AUTH_URL: 'https://paper.example.org',
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  SUMMIT_DATA_DIR: '/srv/auth',
  PAPER_DATABASE_URL: 'postgres://api@db.example.org/paper?sslmode=verify-full',
  TLS_KEY_FILE: '/tls/key',
  TLS_CERT_FILE: '/tls/cert',
};

test('production fails closed on unsafe or missing settings without echoing credentials', () => {
  assert.equal(settings('api', config).host, '127.0.0.1');
  for (const overrides of [
    { BETTER_AUTH_URL: 'http://localhost' },
    { BETTER_AUTH_URL: 'https://paper.example.org/path' },
    { BETTER_AUTH_SECRET: 'x'.repeat(64) },
    { PAPER_ALWAYS_OPEN: '1' },
    { PAPER_DATABASE_URL: 'postgres://api:secret-password@db.example.org/paper?sslmode=require' },
    { PAPER_DATABASE_URL: config.PAPER_DATABASE_URL + '&sslmode=disable' },
    { PAPER_DATABASE_URL: 'postgres://api@localhost/paper?host=/tmp,db' },
    { PAPER_DATA_SECRET: 'secret-password' },
    { SUMMIT_DATA_DIR: 'relative' },
    { PORT: 0 },
  ]) {
    assert.throws(
      () => settings('api', { ...config, ...overrides }),
      (e) => e instanceof ConfigurationError && !e.message.includes('secret-password'),
    );
  }
  assert.throws(() => settings('worker', config), ConfigurationError);
  assert.throws(
    () =>
      settings('worker', { PAPER_MODE: 'alpaca', PAPER_DATABASE_URL: config.PAPER_DATABASE_URL }),
    ConfigurationError,
  );
});

test('HTTPS policy enforces the origin, method and transport budget before sessions', () => {
  const origin = new URL(config.BETTER_AUTH_URL);
  const check = (headers = {}, method = 'POST', url = '/api/paper') =>
    checkRequest({ headers: { host: origin.host, ...headers }, method, url }, origin);
  assert.equal(check({ origin: origin.origin }), '/api/paper');
  assert.equal(check({ host: 'wrong.invalid' }), 421);
  assert.equal(check({ 'sec-fetch-site': 'cross-site' }), 403);
  assert.equal(check({ origin: 'null' }), 403);
  assert.equal(check({ 'content-length': '24001' }), 413);
  assert.equal(check({ 'transfer-encoding': 'chunked' }), 411);
  assert.equal(check({}, 'GET', '//different.invalid'), 400);
  assert.equal(check({}, 'POST', '/login'), 405);
  assert.equal(check({}, 'OPTIONS'), 405);
});

test('only the socket peer reaches auth and the peer budget recovers', () => {
  const req = {
    headers: { 'x-real-ip': 'untrusted' },
    rawHeaders: [
      'Host',
      'paper.example.org',
      'X-Real-IP',
      'untrusted',
      'Forwarded',
      'untrusted',
      'x-forwarded-for',
      'untrusted',
    ],
  };
  setPeer(req, '127.0.0.1');
  assert.deepEqual(req.rawHeaders, ['Host', 'paper.example.org', 'X-Real-IP', '127.0.0.1']);
  assert.equal(req.headers['x-real-ip'], '127.0.0.1');
  const admit = admission();
  for (let i = 0; i < 120; i++) assert.ok(admit('one', 0));
  assert.equal(admit('one', 0), false);
  assert.ok(admit('two', 0));
  assert.ok(admit('one', 100));
});
