import { client } from '../src/server/paper/db.ts';
import { audit } from '../src/server/paper/audit.ts';

try {
  await audit();
  console.log(
    'Reconciled cash, positions, basis, capital, income, reservations, orders and fills.',
  );
} finally {
  await client.end();
}
