# Deploying the paper simulator

## Supported topology

Run one persistent HTTPS API process, one independently supervised market worker, and a dedicated PostgreSQL database. Better Auth uses SQLite WAL on **local persistent storage** on the API host. A second host with an empty SQLite database would issue unrelated identities. Keep a single API writer until auth is migrated to shared storage. Use a direct connection to PostgreSQL for the session-level advisory lock held by the worker. Transaction pooling is incompatible with that lock.

The Node service uses the [Expo Server HTTP adapter](https://docs.expo.dev/versions/latest/sdk/server/) with the exported web application. It serves a fixed index of client assets and runs the API and server-rendered pages in process. It never exposes the server directory as a static file root. The simulator has no live execution adapter. Use simulated quotes until feed rights and exceptional market closures are verified.

## Local release gate

From the repository root use Node 24.12+ or 26, pnpm 10, the PostgreSQL tools (including initdb, pg_ctl, psql, pg_dump and pg_restore), and OpenSSL with req -addext. Run as an ordinary user on macOS or Linux.

```sh
pnpm install --frozen-lockfile
pnpm paper:local
pnpm test
npx @expo/agent-cli typecheck
npx @expo/agent-cli lint
pnpm audit
pnpm audit --prod
pnpm production:build
pnpm production:verify
```

Build in a clean checkout without runtime credentials. The build disables Expo dotenv loading. The verifier takes no database URL or provider keys from the caller. It creates an isolated cluster with TCP disabled on a private temporary socket, temporary auth state, a short-lived localhost certificate and a loopback HTTPS listener. It checks repeated migrations, denied privileges, duplicate worker exclusion, session isolation, headers, authenticated streaming, duplicate commands, worker fills, restarts, stale-feed rejection, cancellation, sign-out and backup recovery. It removes the fixture on exit. The stops and stale-feed wait are intentional. The regular pnpm test suite uses the existing private helper separately.

## First production installation

1. Build in a new immutable release directory. Keep the application sources, scripts, migrations, production dependencies, package metadata and build/production together. Do not build in the directory of a running server. Keep .env.local, editor files, local databases and private keys out of the release.
2. Use a **dedicated database** and three separate identities. The migration owner controls the public schema. Have the database administrator create fresh logins paper_api and paper_worker without role memberships, resource administration privileges or object ownership. Use authenticated connections. The verifier's temporary trust socket is solely for its disposable cluster. Restrict network and database access to the relevant services.
3. Stop existing writers and make a verified backup before upgrading. From the new release, supply the owner connection in PAPER_DATABASE_URL to the migration process only. Supply matching libpq configuration to psql through PGHOST, PGUSER, PGDATABASE and protected credential storage. Verify the target database before executing the grants. The grants restrict schema creation for PUBLIC and replace the two new roles' grants in that schema. Review [PostgreSQL privileges](https://www.postgresql.org/docs/current/ddl-priv.html) before adapting them.

```sh
node scripts/migrate-paper.mjs
psql -X -v api_role=paper_api -v worker_role=paper_worker -f deploy/grants.sql
node scripts/audit-paper.mjs
```

4. Run the auth migration as the API OS user with its own auth settings and umask 077. Use the persistent directory from the previous release. Never point this at an empty replacement directory for an existing deployment.

```sh
node scripts/migrate-auth.mjs
```

5. Launch the production commands below from separate isolated environments. Both perform configuration, database privilege and migration checks before serving. Keep clocks synchronized. The new 004 migration records successful worker passes. The production worker command writes the heartbeat. The development command does not.

```sh
pnpm production:worker
pnpm production:web
```

## Configuration and supervision

Start from [api.env.example](../deploy/api.env.example) and [worker.env.example](../deploy/worker.env.example). Supply actual values through the process supervisor or a secret manager. These commands do not automatically read local dotenv files.

- Each process needs its own PAPER_DATABASE_URL. For TCP, use a named host and sslmode=verify-full with an appropriate CA. Percent-encode credentials. For a protected local socket, use a URI such as `postgres://paper_api@localhost/paper?host=/run/postgresql&port=5432`. Both services reserve up to eight connections each. Allow additional capacity for administration and backups. Production connections set a 2 s lock timeout, 6 s statement timeout and 10 s idle transaction timeout.
- Keep PAPER_MODE consistent across services. Use a separate database for each market scenario. PAPER_ALWAYS_OPEN is disabled for production. Provider secrets belong only to the worker. See the [market configuration](paper-trading.md). Do not supply brokerage credentials.
- Set BETTER_AUTH_URL to the exact public HTTPS origin without a trailing slash. Use a stable, high-entropy BETTER_AUTH_SECRET, for example one generated with `openssl rand -hex 32` into a secret store. Back it up separately. Use a directory owned by the API user with mode 0700 for SUMMIT_DATA_DIR. Keep all writable data outside the application release.
- TLS_CERT_FILE contains the full certificate chain. Restrict TLS_KEY_FILE to the API service. Restart the API after certificate rotation. The default listener is 127.0.0.1 on port 8443. For internet access, configure an explicit bind address, firewall and a source-preserving TCP path to the HTTPS listener. Keep the original public Host. Do not use an HTTP reverse proxy with this profile. Client forwarding headers are stripped. Only the TLS peer is passed to [Better Auth rate limiting](https://www.better-auth.com/docs/concepts/rate-limit). A proxy that hides client IPs would combine all clients in one bucket.
- The optional [systemd template](../deploy/paper@.service) expects paper-api and paper-worker OS accounts, /etc/paper/api.env and /etc/paper/worker.env with root-only read permissions, /usr/bin/node and a read-only release at /opt/paper/current. Use /var/lib/paper-api for auth and ensure the directory exists for the first migration. Install as paper@.service and run instances paper@api and paper@worker. Review the template on the target OS, including TLS key access and socket permissions. It uses unprivileged ports. Terminate with SIGTERM and allow 45 seconds for streams to close.
- For future native releases, set EXPO_PUBLIC_AUTH_URL to the deployed HTTPS origin at build time. Public variables must contain no secrets. Complete platform identifiers, app signing and physical-device validation separately.

## Probes and operating limits

| Endpoint | Meaning | Operational response |
| --- | --- | --- |
| /livez | The HTTPS listener responds | Restart a hung process after repeated failures |
| /readyz | Auth storage and PostgreSQL are readable | Remove an unready instance from traffic and investigate storage |
| /marketz | The selected worker recently completed a pass on fresh market data | Alert on sustained failure. Keep the API available for cancellation and history |

Probes return only a status and generic text. Database probes share a result for one second. A paused replay intentionally fails the market probe. A healthy heartbeat does not guarantee every provider symbol is fresh. Check individual stale quotes, provider failures and account processing logs. Alert on repeated 429 or 5xx responses, elevated latency, restart loops, certificate expiry, low disk space and backup age. Never log cookies, request bodies or credential-bearing URLs.

The HTTPS service caps concurrent sockets at 1,024 and applies a peer budget of 120 dynamic requests with ten credits replenished per second before authentication. Additional session and portfolio limits apply. Use fixed-length JSON requests up to 24,000 bytes for trading and 65,536 bytes overall. Chunked uploads are rejected. Keep streaming unbuffered. The [security headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) allow the SDK 58 hydration script by hash. Verify browser hydration and lazy routes on SDK upgrades. The PostgreSQL valuation table can gain approximately 525,600 minute points per account per year, plus transactions. Monitor growth and test retention and partitioning before expansion.

## Backup and rollback

Stop both writers so the files describe one recovery point. As a trusted backup user set SUMMIT_DATA_DIR and the explicit libpq PGHOST, PGDATABASE, PGUSER and PGSSLMODE settings. Use a protected password file or local peer authentication. Use a new absolute path on private storage.

```sh
pnpm production:backup /secure/backups/unique-release-id
```

Keep the READY marker, paper.dump and summit.sqlite together. Protect the files as credentials and encrypt them off-host. The command does not upload anything. Discard incomplete pairs. Schedule and test backups to meet the operator's recovery objectives.

For recovery use a separate empty database and an empty private auth directory. Run pg_restore with --exit-on-error --no-owner --no-privileges against that database as its owner. Copy the saved SQLite file as summit.sqlite with mode 0600. Never mix in WAL files from a previous instance. Verify PRAGMA integrity_check, restore the matching auth secret, reapply grants and reconcile via scripts/audit-paper.mjs. Restore the matching release before attempting an upgrade. For rollback after a schema change, restore the matching backup pair with the previous code in isolation. Reconcile any later activity before switching traffic. A rollback that discards accepted trades is unsafe.

## Public release checks

Verify certificate issuance and renewal, reachability, firewall rules, role membership, real client IP distribution, passkeys on the final domain, off-host restore and monitored load on the target host before allowing users. Review the app name, brand assets, public disclosures and paper-trading identification before distribution. No cloud service, live market entitlement or app-store account is needed for the rehearsal.
