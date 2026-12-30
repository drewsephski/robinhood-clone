import { client } from '../src/server/paper/db.ts';
try {
  const errors = await client`
 with totals as (
 select account,sum(cash) cash,sum(inventory) inventory,-sum(income) realized,-sum(capital) capital
 from journal group by account
 ), movements as (
 select account,symbol,sum(units) units,sum(inventory) cost from journal where symbol is not null group by account,symbol
 union all select account,key,(value->>'units')::bigint,(value->>'cost')::bigint from journal,jsonb_each(lots)
 ), positions as (
 select account,symbol,sum(units) units,sum(cost) cost from movements group by account,symbol
 ), projected as (
 select id as account,key as symbol,(value->>'units')::bigint units,(value->>'cost')::bigint cost from paper_account,jsonb_each(state->'positions')
 )
 select id from paper_account a left join totals t on t.account=a.id
 where t.cash is distinct from (state->>'cash')::bigint or t.realized<>(state->>'realized')::bigint or t.capital<>(state->>'capital')::bigint
 union select account from positions full join projected using(account,symbol)
 where coalesce(positions.units,0)<>coalesce(projected.units,0) or coalesce(positions.cost,0)<>coalesce(projected.cost,0)`;
  if (errors.length)
    throw Error('Ledger divergence for accounts ' + errors.map((e) => e.id).join(','));
  console.log('Reconciled cash, positions, basis, capital and realized income.');
} finally {
  await client.end();
}
