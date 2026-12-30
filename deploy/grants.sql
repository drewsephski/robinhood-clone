-- Apply as owner on a dedicated database after migrating. Use two fresh login
-- roles without memberships. psql quotes identifiers supplied with -v.
\set ON_ERROR_STOP on
BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM :"api_role", :"worker_role";
GRANT USAGE ON SCHEMA public TO :"api_role", :"worker_role";
GRANT SELECT ON instrument, paper_migration, paper_account, paper_order,
  market_frame, market_bar, valuation, paper_worker_status TO :"api_role", :"worker_role";
GRANT INSERT ON journal, valuation, paper_order, order_event TO :"api_role", :"worker_role";
GRANT UPDATE (state, sampled, active) ON paper_account TO :"api_role", :"worker_role";
GRANT UPDATE (ticket) ON paper_order TO :"api_role", :"worker_role";
GRANT SELECT ON journal, order_event TO :"api_role";
GRANT INSERT ON paper_account TO :"api_role";
GRANT SELECT, INSERT ON legacy_fill, paper_command TO :"api_role";
GRANT INSERT, UPDATE ON market_bar, market_frame, paper_worker_status TO :"worker_role";
COMMIT;
