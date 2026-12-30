#!/bin/bash
set -euo pipefail
umask 077
test -d /data
: "${RAILWAY_PUBLIC_DOMAIN:?missing public domain}"
export PGDATA=/data/postgres PGHOST=/run/paper PGDATABASE=paper PGPORT=5432
install -d -m 700 -o postgres -g postgres "$PGDATA"
install -d -m 755 -o postgres -g postgres "$PGHOST"
install -d -m 700 -o node -g node /data/auth
password="${SUMMIT_BOOTSTRAP_PASSWORD:-}"
unset SUMMIT_BOOTSTRAP_PASSWORD
if [[ ! -f "$PGDATA/PG_VERSION" ]]; then
  gosu postgres initdb --auth-local=peer --auth-host=reject -E UTF8 --locale=C >/dev/null
fi
# Only the corresponding Linux identity can connect as each role.
printf 'local all all peer map=app\n' >"$PGDATA/pg_hba.conf"
printf 'app postgres postgres\napp node paper_api\napp market paper_worker\n' >"$PGDATA/pg_ident.conf"
gosu postgres pg_ctl -o "-h '' -k $PGHOST -c shared_buffers=32MB -c max_connections=32 -c max_wal_size=256MB" -w start
cleanup(){
  trap - EXIT TERM INT
  if [[ -n "${api:-}" ]]; then kill -TERM "$api" 2>/dev/null || true; fi
  if [[ -n "${worker:-}" ]]; then kill -TERM "$worker" 2>/dev/null || true; fi
  wait || true
  gosu postgres pg_ctl -m fast -w stop
}
trap cleanup EXIT
trap 'exit 0' TERM INT
gosu postgres psql -X -v ON_ERROR_STOP=1 -d postgres <<'SQL'
SELECT 'CREATE DATABASE paper' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='paper')\gexec
SELECT 'CREATE ROLE paper_api LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='paper_api')\gexec
SELECT 'CREATE ROLE paper_worker LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='paper_worker')\gexec
SQL
dburl(){ printf 'postgres://%s@localhost/paper?host=/run/paper&port=5432' "$1"; }
gosu postgres env -i PATH="$PATH" PAPER_DATABASE_URL="$(dburl postgres)" node scripts/migrate-paper.mjs
gosu postgres psql -X -v api_role=paper_api -v worker_role=paper_worker -f deploy/grants.sql
if [[ ! -s /data/auth/secret ]]; then
  gosu node sh -c 'openssl rand -hex 32 > /data/auth/secret'
fi
authenv=(PATH="$PATH" NODE_ENV=production BETTER_AUTH_TRUST_PROXY=1 SUMMIT_PRIVATE_BETA=1 SUMMIT_DATA_DIR=/data/auth
  BETTER_AUTH_URL="https://$RAILWAY_PUBLIC_DOMAIN" BETTER_AUTH_SECRET="$(cat /data/auth/secret)")
gosu node env -i "${authenv[@]}" node scripts/migrate-auth.mjs
gosu node env -i "${authenv[@]}" SUMMIT_SEED=1 SUMMIT_BOOTSTRAP_PASSWORD="$password" node deploy/beta/seed.mjs
unset password
gosu market env -i PATH="$PATH" PAPER_DATABASE_URL="$(dburl paper_worker)" node scripts/production/start.mjs worker &
worker=$!
gosu node env -i "${authenv[@]}" PORT=8080 BIND_ADDRESS=0.0.0.0 PAPER_DATABASE_URL="$(dburl paper_api)" node deploy/beta/api.mjs &
api=$!
wait -n "$worker" "$api" || true
exit 1
