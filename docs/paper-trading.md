# Operating the paper simulator

Everything is simulated, including cash transfers. Never supply a live brokerage credential. The sole optional external network integration for quotes is a read-only HTTPS client restricted to data.alpaca.markets. Trading works without provider keys.

## Local development

Use Node 24.12+ or Node 26, pnpm 10 and PostgreSQL tools on PATH. The helper uses a private Unix socket on macOS or Linux. For another environment, point PAPER_DATABASE_URL at a dedicated PostgreSQL database and omit the local helper. Keep secrets in a private .env.local ignored by Git. Keep the existing BETTER_AUTH_SECRET and SUMMIT_DATA_DIR unchanged. See the [README](../README.md) for first-time auth setup.

```sh
pnpm install --frozen-lockfile
pnpm auth:migrate
pnpm paper:local
pnpm paper:migrate
pnpm paper:worker
```

In another terminal run `npx @expo/agent-cli dev --web --port 8081` and open [the login page](http://localhost:8081/login). For devices use the same project via `npx @expo/agent-cli dev --android --local` or `--ios --local`. Set EXPO_PUBLIC_AUTH_URL to the API origin reachable from a physical device. In development the native app defaults to Metro's host. Web mutations must come from BETTER_AUTH_URL.

The worker is an independent Node entry point in this repository. Keep it running when closing the app. Ctrl-C stops the foreground worker. Use `pnpm paper:local --stop` after stopping the API and worker to shut down the isolated server. It does not remove data. Local files are under ~/.local/share/summit-pg with directory mode 0700, no TCP, and a private trust socket on port 55436. Use a separately managed Postgres with credentials and TLS outside development.

## Migration and recovery

1. Back up the existing auth SQLite database including WAL consistently, the stable auth secret, and the paper database. Test restore in isolation. Do not reset identities to change data providers.
2. Run `pnpm paper:migrate` before starting new code. It applies missing ordered SQL files once, under a transaction-scoped advisory lock, and seeds the instrument catalog. Keep applied files immutable. Prefer a corrective forward migration. Restore the backup with matching code for rollback.
3. First open each account on the device that has its saved portfolio. The server keys accounts by authenticated Better Auth user ID and portfolio name. The first successful initialization wins. A later device cannot overwrite the shared book. The app retains all legacy local strings. Invalid portfolios block that import. Recover the original device backup before retrying. Conflicting device copies require manual reconciliation.
4. Only v1 initialization checks the original fixed-price equity. Imported cash, shares and remaining cost become an opening journal entry. The last eight available receipts are archived separately to avoid applying them twice. Earlier transactions and historical realized gains cannot be recovered from v1. Realized income and the return series start at migration. Device inputs are self-reported, unsuitable for competitive rankings.
5. Use `pnpm paper:audit` after migrations and periodically in operations. It independently sums immutable entries and compares cash, net capital, income, per-symbol quantity and basis to the current projection. It also checks live reservations against persisted tickets and fill quantities and cash against the journal. Investigate discrepancies before accepting more trades. Never edit ledger rows. Use a migration role distinct from the application's role and deny DDL, TRUNCATE and history changes to the runtime role.

Use the same identity on both devices to see the same account. A new guest has a separate identity. The existing web passkey path supports returning users. Guest sessions expire, and native passkey registration is outside this change. Watchlist membership and prediction choices retain the existing device storage behavior.

## Execution contract

- A POST to /api/paper uses the session cookie. The user header must match it. The order client generates a new key for each review and reuses it for a failed submission. The database unique key is scoped to one portfolio. Reusing it with a changed payload fails.
- All changes take a Postgres row lock after resolving the owner. The worker takes the same lock. An account's bounded JSON projection contains positions, up to 100 working orders and 50 rules. The order table, immutable lifecycle events, immutable journal, valuation and command receipt commit with it. GET history is paginated in groups of 25. The stream carries the quote batch and account revision. The stream rotates every 25 seconds and checks the session before each update. Keep proxies from buffering SSE.
- Price integers are millionths of USD, units are hundred-millionths of a share, and cash, basis and realized income are cents. BigInt products and division avoid binary money arithmetic. Quantity conversion rounds down. The account carries signed sub-cent residuals separately for purchases and sales across executions, including across canceled tickets. An outstanding pre-upgrade ticket contributes its old residual at the first new settlement. A positive posting is a debit. Each journal row enforces cash + inventory at cost + income + capital = 0. Selling releases proportional weighted-average basis. Full sales release the entire remaining cost. Chart percentages use floating point for display only.
- Market orders use ask for buys or bid for sells with adverse slippage. Limits must remain marketable after slippage and can improve. A dollar buy reserves a spending budget. A dollar sale converts to a fixed quantity on acceptance. Market share buys reserve an estimate. A price gap can use remaining free cash, otherwise the order is rejected or its remainder canceled. No margin, short sales, external fund movements, real execution, account-to-account matching, corporate actions, dividends, fees or settlement delays.
- Day orders placed after close target the next session close. Equities use America/New_York regular hours, recurring holidays and early closes. Review extraordinary closures annually. Crypto uses UTC days and trades continuously. Synthetic prices can move outside execution hours. GTC remains active until filled or canceled. All orders on one side in an account share one liquidity allowance per symbol and quote timestamp. A retry or cancellation cannot replenish that allowance. There is no global queue across accounts.
- Daily and weekly purchases use elapsed wall-clock intervals beginning one interval after creation. They wait for an open market and coalesce missed intervals into one attempt. Insufficient funds result in a rejected receipt. Price alerts persist in the app and do not send push notifications.
- Value snapshots use actual cash and marked holdings on changes and roughly every minute. The current chart extends them with live marks. Ranges include the last sample before the boundary where available. Dollar gains subtract transfers. Time-weighted returns link each period's ending value less the net flow divided by its starting value. VOO comparison is a price return. Candle history begins when the worker records prices. Quotes and bars are sampled, with no invented prehistory. If the worker is offline, no intragap fills or snapshots are fabricated. Restart rechecks the saved tick before advancing. Simulation and provider modes still enforce freshness. Replay freezes its clock during downtime.

## Market settings

Use environment variables only on the API and worker. Restart both after changing settings. Isolate each scenario in a separate paper database to prevent repricing a book or executing pending orders against unrelated data.

| Variable | Default and meaning |
| --- | --- |
| PAPER_DATABASE_URL | Development uses the private local cluster when unset. Required for production. Use a direct connection for the worker's session advisory lock. |
| PAPER_MODE | simulated, replay or alpaca. Simulation uses deterministic multi-scale noise keyed by the clock and ticker. |
| PAPER_SPREAD_BPS | 4 total basis points for simulated and replay prices |
| PAPER_SLIPPAGE_BPS | 1 adverse basis point for each fill |
| PAPER_LIQUIDITY | 500 whole shares or coins per account, symbol and side per new quote |
| PAPER_ALWAYS_OPEN | Set to 1 only for synthetic 24-hour practice with UTC expiry |
| PAPER_REPLAY_FILE | Absolute path to a JSON array of complete frames in ascending order |
| PAPER_REPLAY_INTERVAL_MS | 1000, adjustable from 250 to 10000 |
| PAPER_DATA_AUTHORIZED | Set to yes only with rights covering access, display, storage, audience and use |
| PAPER_DATA_KEY, PAPER_DATA_SECRET | Server-only authorized data credentials. Never add to EXPO_PUBLIC variables. |
| PAPER_FEED | iex by default, sip with appropriate entitlement |

For a keyless replay, run `pnpm paper:tape /tmp/practice.json` after at least two full simulated minutes. The command writes up to 1,440 recorded simulated minute closes and volumes and refuses to overwrite a file. Each frame contains time in Unix milliseconds, prices as a symbol-to-USD object for every catalog symbol, and optional volumes by symbol. Licensed historical input can use the same format. Replay creates a quote at each recorded close. It does not infer intrabar executions. Use a fresh paper database for a new tape, migrate it, then run API and worker with PAPER_MODE=replay and PAPER_REPLAY_FILE set. The saved market clock resumes on the next record and pauses at the end. In-app chart replay and scrubbing only change the display. They cannot move the shared execution clock.

Alpaca uses two batch snapshot calls every three seconds with exponential backoff. Missing or crossed quotes retain a stale mark, and an incomplete initial catalog prevents starting that feed. The engine blocks stale fills after 12 seconds without a worker update, or 30 seconds of quote age for the optional provider. Do not assume the ability to access an endpoint implies redistribution permission. See [provider and license research](trading-research.md).

## Verification and deployment

See the [production deployment guide](deployment.md) for the isolated HTTPS rehearsal, service configuration, role grants and recovery steps.

Run `pnpm paper:local` before `pnpm test`. The integration suite creates and drops only a private test schema on the helper cluster and uses temporary SQLite for sessions. Run `npx @expo/agent-cli typecheck`, `npx @expo/agent-cli lint`, `npx @expo/agent-cli export --platform all`, and native smoke checks. Exports are JS bundles, not store-signed apps.

Use a persistent Node server for Expo Router and Better Auth, and one supervised worker per database. Keep trusted forwarding and rate limits on the proxy, restrict origins, monitor worker heartbeat, account processing errors, backlog, database growth and reconnect rates. Back up and partition or archive history as volume grows. The SQLite auth store still requires persistent storage and a single API host. Load testing, role and backup verification, exchange entitlements, and native release testing are prerequisites for public hosting.

### API limits and perimeter

Use TLS, restrict direct access to the origin, enforce short request timeouts and a body limit at the proxy, and disable buffering for /api/paper streams. By default Better Auth ignores user-supplied IP headers and shares its rate limit by endpoint. For hosting, set BETTER_AUTH_TRUST_PROXY=1 **only** when a trusted ingress strips any incoming X-Real-IP and sets it to the client address for every request. Follow [Better Auth’s guidance](https://www.better-auth.com/docs/concepts/rate-limit). Verify throttling from independent clients before opening access.

The API adds a single-process authenticated bucket with a burst of 60 credits per user, refilling five per second. A GET uses one, a POST two and a stream opening three, with six concurrent streams per user. The bucket count is bounded at 10,000. Handle HTTP 429 with backoff and preserve the command key when retrying. Put an independent connection and rate limit before session lookup. Limits in this process cannot coordinate replicas. The app requests compact command responses. Other clients can omit compact to retain the original history fields.

### Local validation notes

See the [readiness audit](production-readiness.md) for regression tests, load results, dependency overrides and deployment checks. Run `pnpm stress:paper` with the local Postgres helper running. This uses a temporary schema on the helper, ignores PAPER_DATABASE_URL and generates a year of test marks. Do not benchmark on a host serving real users.

### Diagnosing load

Run `pnpm profile:paper` on the local helper. It uses a new disposable schema and an eight-connection pool. It records SQL statement counts, request latency percentiles, event-loop delay and sampled PostgreSQL lock waits. The last workload delays writes for one account by 3 ms. Use `otherP95` to see how that affects other accounts. Repeat runs on a quiet host and compare like workloads. Use the exported server for HTTP tests. Metro can exhaust the Node heap when serving several development bundles concurrently.

The API queues transactions in arrival order per owner and portfolio, before borrowing a connection. Up to 128 outstanding jobs per portfolio and 2,048 per process are admitted. A queued job expires after five seconds. Running transactions keep their place through commit or rollback. A 429 includes Retry-After. Retry the identical command with its original key. Set database lock and statement timeouts on the application role for your deployment. A queue deadline cannot cancel a running SQL transaction.

Identical in-flight submissions share one result. Later retries still check the persisted payload and return the original receipt. Compact refreshes read the last committed state without waiting behind a writer. The worker and other API processes synchronize through the existing PostgreSQL locks. Stream clients share a serialized market frame for up to 700 ms. Only the authenticated account's revision goes to each client, with revision lookups grouped for up to 16 ms or 256 readers. Authentication is rechecked on every event.

### Android cold start

With an Android SDK, Java, a configured emulator and the database and worker running, start with no Metro instance for this project. Run `pnpm android:smoke`. The project uses Expo Go. This command boots the worktree device and starts Metro on port 8085. Override the port with PAPER_ANDROID_PORT. Use `pnpm android:smoke --reuse` to repeat against that same bound device and port. It stops the Expo Go app on that device and opens /login in a fresh process, which redirects an onboarded session to the dashboard. It leaves Metro running for inspection. Check the screenshot, including any first-use Expo Go dialog. Run `npx @expo/agent-cli dev:stop --port 8085 --release` to stop that server and release the device.

The wrapper gives device boot and Metro six minutes and initial app attachment four minutes. It checks the freshly launched process without forcing another reload during debugger attachment. A missing runtime or failed smoke check still exits nonzero. iOS simulator execution requires Xcode.
