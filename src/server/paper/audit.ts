import { client } from './db.ts';
import { reconcile } from '../../trading/engine.ts';
import type { State } from '../../trading/types.ts';

export async function audit() {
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
 , fills as (
 select account,order_id,sum(abs(units)) units,sum(abs(cash)) amount,min(symbol) symbol,max(symbol) last_symbol,
 min(kind) side,max(kind) last_side from journal where order_id is not null group by account,order_id
 ), working as (
 select id as account,ticket->>'id' as order_id,ticket from paper_account,jsonb_array_elements(state->'pending') ticket
 ), tickets as (
 select account,id as order_id,ticket from paper_order where ticket->>'status' in ('Pending','Partial')
 )
 select id from paper_account a left join totals t on t.account=a.id
 where t.cash is distinct from (state->>'cash')::bigint or t.realized is distinct from (state->>'realized')::bigint or t.capital is distinct from (state->>'capital')::bigint
 union select account from positions full join projected using(account,symbol)
 where coalesce(positions.units,0)<>coalesce(projected.units,0) or coalesce(positions.cost,0)<>coalesce(projected.cost,0)
 union select account from tickets full join working using(account,order_id)
 where tickets.ticket is distinct from working.ticket
 union select o.account from paper_order o left join fills f on f.account=o.account and f.order_id=o.id
 where coalesce(f.units,0)<>(ticket->>'filled')::bigint or coalesce(f.amount,0)<>(ticket->>'amount')::bigint
 or f.symbol<>o.symbol or f.last_symbol<>o.symbol or f.side<>ticket->>'side' or f.last_side<>ticket->>'side'
 union select id from paper_account where active is distinct from
 (jsonb_array_length(state->'pending')>0 or exists(select 1 from jsonb_array_elements(state->'rules') r where r->>'triggered' is null))`;
  if (errors.length)
    throw Error('Ledger divergence for accounts ' + errors.map((e) => e.id).join(','));
  // Read bounded pages so a large book of accounts cannot exhaust the audit process.
  let after = '0';
  for (;;) {
    const page = await client<
      { id: string; state: State }[]
    >`select id,state from paper_account where id>${after} order by id limit 250`;
    for (const row of page) reconcile(row.state);
    if (page.length < 250) break;
    after = page[page.length - 1].id;
  }
}
