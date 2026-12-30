import { expo } from '@better-auth/expo';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { anonymous } from 'better-auth/plugins/anonymous';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const origin = new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:8081');
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32)
  throw new Error('Set BETTER_AUTH_SECRET before starting the app.');

// Keep WAL writes outside Metro's watched tree and reuse the handle across dev reloads.
const folder = process.env.SUMMIT_DATA_DIR ?? join(homedir(), '.local', 'share', 'summit-preview');
const runtime = globalThis as typeof globalThis & { summitDb?: DatabaseSync };
function openDatabase() {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(folder, 'summit.sqlite'));
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  return db;
}
const database = (runtime.summitDb ??= openDatabase());

export const auth = betterAuth({
  appName: 'Robinhood · Paper trading',
  baseURL: origin.origin,
  secret,
  database,
  trustedOrigins: ['summit-preview://'],
  session: { expiresIn: 60 * 60 * 24 * 30, disableSessionRefresh: true },
  user: {
    additionalFields: {
      welcomeDismissed: { type: 'boolean', required: false, defaultValue: false },
    },
  },
  rateLimit: { enabled: true, storage: 'database' },
  plugins: [
    expo(),
    anonymous({ generateName: () => 'Guest' }),
    passkey({
      rpID: origin.hostname,
      rpName: 'Robinhood · Paper trading',
      origin: origin.origin,
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      registration: {
        requireSession: false,
        resolveUser() {
          const id = crypto.randomUUID();
          return { id, name: `Practice ${id.slice(0, 8)}` };
        },
        async afterVerification({ ctx, user }) {
          // A returning session already has an identity. Never link by a client-supplied name.
          const existing = await ctx.context.internalAdapter.findUserById(user.id);
          if (existing) return;
          const account = await ctx.context.internalAdapter.createUser(
            {
              email: `${user.id}@passkey.invalid`,
              emailVerified: false,
              name: user.name,
            },
            { method: 'passkey' },
          );
          return { userId: account.id };
        },
      },
    }),
  ],
});
