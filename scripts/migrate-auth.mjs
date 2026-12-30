import { getMigrations } from 'better-auth/db/migration';
import { auth } from '../src/server/auth.ts';

const migrations = await getMigrations(auth.options);
await migrations.runMigrations();
console.log('Summit authentication schema is up to date.');
