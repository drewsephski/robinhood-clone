import { auth } from '../../src/server/auth.ts';

const email = 'owner@summit.invalid';
const db = globalThis.summitDb;
if (!db.prepare('SELECT id FROM user WHERE email = ?').get(email)) {
  const password = process.env.SUMMIT_BOOTSTRAP_PASSWORD;
  if (!password || password.length < 20) throw Error('Set a private beta password');
  await auth.api.signUpEmail({ body: { name: 'My portfolio', email, password } });
  db.exec('DELETE FROM session');
}
db.close();
