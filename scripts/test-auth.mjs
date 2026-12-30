import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getMigrations } from 'better-auth/db/migration';

test('Paper trading guest sessions expire after 30 days and are revoked on sign-out', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'summit-test-'));
  t.after(() => {
    globalThis.summitDb?.close();
    rmSync(folder, { recursive: true, force: true });
  });

  const origin = 'http://localhost:8081';
  process.env.SUMMIT_DATA_DIR = folder;
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString('hex');
  process.env.BETTER_AUTH_URL = origin;
  const { auth } = await import('../src/server/auth.ts');
  await (await getMigrations(auth.options)).runMigrations();

  function request(path, method, cookie = '', body = {}) {
    return auth.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method,
        headers: { origin, cookie, 'content-type': 'application/json' },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      }),
    );
  }

  const login = await request('sign-in/anonymous', 'POST');
  assert.equal(login.status, 200);
  const cookie = login.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ');
  const { user, session } = await (await request('get-session', 'GET', cookie)).json();
  assert.equal(user.isAnonymous, true);
  const lifetime = Date.parse(session.expiresAt) - Date.parse(session.createdAt);
  assert.ok(Math.abs(lifetime - 30 * 86400000) < 1000);

  assert.equal(user.welcomeDismissed, false);
  const dismiss = await request('update-user', 'POST', cookie, { welcomeDismissed: true });
  assert.equal(dismiss.status, 200);
  const updated = await (await request('get-session', 'GET', cookie)).json();
  assert.equal(updated.user.welcomeDismissed, true);

  const logout = await request('sign-out', 'POST', cookie);
  assert.equal(logout.status, 200);
  assert.equal(await (await request('get-session', 'GET', cookie)).json(), null);
});
