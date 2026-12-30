# Trading simulator readiness review

Scope covers the TypeScript execution engine, PostgreSQL ledger, scheduled worker, market adapters, Expo API and client. All settlements and test data are simulated. Use the [runbook](paper-trading.md) for setup.

## Findings and changes

| Risk | Mitigation and regression check |
| --- | --- |
| Rounding per ticket let splitting a trade change settled cash. Dollar partials could lose quantity. | Carry the signed residual by side across transactions. Use the remaining budget adjusted for the carry when sizing a dollar slice. Eight slices at $100.005 for $800.04 now buy exactly eight shares. |
| Reusing one quote replenished liquidity on each new ticket. | Persist consumption per account, symbol, side and quote time. Cancel, reload and redeliver the same quote in tests. |
| Very low limits could overflow a quantity conversion. High sale proceeds could prevent withdrawing cash. | Check the integer bound before conversion. Apply the cash ceiling only to deposits. |
| A delayed worker could act on stale data or skip a published replay tick after a crash. | Recheck freshness after locking. Revisit the saved tick on startup, skip previously consumed volume, and process expirations during provider errors. Validate trade and quote age, crossed quotes and timestamp regressions. |
| Balanced entries could still have the wrong sign, missing fields or invalid transitions. | Migration 003 adds posting, ticket and account checks, strengthens transition guards and makes valuations append-only. The independent auditor compares quantities, cost, cash, reserves and order totals. Tests deliberately corrupt a disposable projection and require detection. |
| Excess streams, revoked sessions and untrusted forwarding headers | Recheck the session per event, limit streams and requests, and require explicit trusted ingress configuration. Test a real sign-out during streaming. |
| Repeated history downloads, sorting long histories and locking every portfolio separately | Use compact responses, share the client subscription, batch writes, prefilter dormant orders, batch passive marks under row locks and seek into the timeline index. Keep transfer sums across hidden points. |
| Double taps and false returns during transfer refresh | Protect actions synchronously, keep a retry key and invalidate the old return baseline when net capital changes. |

## Dependency review

The initial production scan flagged two high and nine moderate advisories. Two narrow pnpm overrides select css-select 7 for react-native-svg and minimatch 11.0.31 for @expo/fingerprint. The lockfile now resolves domutils 4.1.2 and css-what 8.1.0. See the [domutils selector](https://github.com/advisories/GHSA-42h4-gpjh-8xhf), [domutils feed](https://github.com/advisories/GHSA-67qx-9g9r-35qr), [css-what](https://github.com/advisories/GHSA-4x64-245j-54h4) and [minimatch](https://github.com/advisories/GHSA-c859-jr93-m5j4) advisories. Both `pnpm audit` and `pnpm audit --prod` returned zero known findings after installation. The overrides cross major versions. Recheck SVG rendering, fingerprints and native bundles on upgrades, and remove the overrides once upstream versions cover these fixes. Keep untrusted SVG out of the app.

## Load investigation

The original 4,096-call stress run ranged from 32 requests/s on a heavily contended machine to 1,952 requests/s at 22 ms p95 before optimization on a quieter machine. The large difference cannot be attributed to one code change. A controlled test isolated a separate repeatable issue. Concurrent writes on one portfolio took all eight connections while seven waited on the same PostgreSQL lock. Unrelated portfolios then had to wait for a free connection.

The API now queues transactions per portfolio before acquiring a connection. Matching in-flight retries share a result. PostgreSQL still protects command identity and serialized mutations across processes. A compact refresh reads one committed row. Two combined SQL statements eliminate separate round trips for the valuation predecessor and the idempotency record, reducing a compact deposit from ten statements to eight. Streams batch revision lookups and serialize the shared quote frame once. See the [runbook](paper-trading.md) for queue limits, deadlines and retry behavior.

Run `pnpm profile:paper` with the local helper. Three paired runs used 32 callers, an eight-connection pool, disposable schemas, and a temporary control copy that passed requests straight through the queue while retaining the updated SQL. The order of the two variants was reversed in the second pair. Each run reconciled all 2,880 unique deposits. Values below are medians of the three runs per variant. Host activity varied, so these are diagnostics for the workload, not a hosting capacity estimate.

| Measurement | Queue bypassed | Queue enabled |
| --- | ---: | ---: |
| One portfolio, 1,024 distinct commands, p95 | 44.8 ms | 25.3 ms |
| One portfolio, 1,024 paired retry calls, p95 | 33.4 ms | 17.0 ms |
| SQL statements for paired retries | 6,144 | 4,096 |
| Peak sampled lock waiters during same-portfolio bursts | 7 | 0 |
| Other portfolios' p95 during a slow writer | 122.3 ms | 6.2 ms |
| All callers' p95 during a slow writer | 137.0 ms | 128.1 ms |

The last two rows use ten bursts of 24 commands for one portfolio with a 3 ms update delay and eight for independent portfolios. The slow portfolio still executes serially. A separate regression test holds a row lock and requires an unrelated deposit and a committed compact read to finish before releasing it. Additional tests cover deadline expiry, both admission caps, recovery from rollback, independent Node processes submitting the same key, and 300 stream readers across account and batch boundaries.

## Validation

Run `pnpm paper:local`, `pnpm test`, `pnpm stress:paper` and `pnpm paper:audit`. The database integration and stress suites create private schemas on the helper and drop them in cleanup. The audit command reads the configured portfolio database. For full application checks use a separate database and SUMMIT_DATA_DIR.

The local run used the private PostgreSQL 14 socket, Node 26, Expo SDK 58 and simulated quotes. Timing depends heavily on competing workloads. These are observations from individual runs.

| Check | Observed result |
| --- | --- |
| Application tests | 44 passed across auth, market, legacy, provider, execution, database and deployment policy suites. Includes the $8,565.90 increase after a $1 NVDA move. |
| Deterministic model | 250,000 operations, 120,732 executions. Independent BigInt checks for rounded notional, signed cash, proportional basis, units and realized income. No unexplained drift. |
| Direct database load | 32 concurrent callers on eight connections. 4,096 requests including retries yielded 2,048 commands and 2,048 non-opening postings. The mixed workload took 1.399 s at 2,928 requests/s, 15 ms p95 and 24 ms p99. This measures direct account calls, including duplicate requests. |
| Concurrent stress | Three simultaneous copies in separate schemas on the same server. Across 96 callers and 24 pool connections, 12,288 mixed requests yielded exactly 6,144 commands and 6,144 non-opening postings. Each run reconciled. Per-run p95 was 52–54 ms and p99 was 73–79 ms. Each repeated the same deterministic model seed. |
| Reservations | 64 contenders for the same shares produced one working ticket. 32 copies of a cancellation released it once. |
| Worker | 128 resting limits crossed, partially filled, received a duplicate tick and completed on the next quote. The three passes took 103 ms combined. The separate initial sampling pass took 41 ms. |
| Chart history | Over 525,600 marks downsampled to 180 points in 4 ms, preserving net transfers and the final mark. |
| Local HTTP exercise | Six isolated guest sessions and six streams, 120 concurrent authenticated requests including retries, 60 filled orders. Matching final revisions and histories. 259 ms total submit time and 240 ms p95. Session setup is excluded and observed two 60-second backoffs after the shared Better Auth sign-in limiter returned HTTP 429. |
| Recovery | Restored a local pre-003 Postgres dump into a disposable database, migrated and reconciled it. The follow-up restore of a current QA database matched all five accounts, four orders and seven postings and reconciled. A SQLite backup passed integrity_check with six sessions. Tested resuming partial fills from a fresh Node process. In a separate three-tick replay, stopped after publishing the only marketable tick and before processing it. Restarting twice produced one fill and exactly 66 bars across 22 symbols. |

Expo lint and typecheck passed. Local exports succeeded for web, Android and iOS. Automated desktop and phone-width web flows verified a market purchase, resting limit and cancellation with another client observing the reservation and release. Alerts, recurring schedules, history and candles were exercised. The configured auth secret was absent from 100 exported client files. No iOS simulator was available.

### Android cold launch

The earlier timeout occurred before Metro served the bundle. The detached Expo CLI wait defaulted to 120 seconds even though the emulator could take up to 240 seconds. A separate forced reload during attachment also produced an inconclusive debugger check with a visible app. `pnpm android:smoke` now gives boot and initial attachment separate budgets, explicitly stops Expo Go, opens /login in a fresh process, and probes that process without a second reload. The app defers dashboard and stock module initialization until authentication, shows a loading state during session lookup and module loading, bounds native auth requests and avoids configuring a custom splash in Expo Go.

The Android 14 emulator started from a released device with Metro stopped. Expo reported 43.4 seconds for startup and load, then 3.2 seconds for the relaunched process to attach. The runtime, error window and login screenshot passed. A separate authenticated cold process on the same bound device restored the dashboard with $347,812.46 buying power. These are Expo Go diagnostics. They do not measure signed release launch times. Both web viewports kept the same balance node at full opacity across six values each, including reduced motion at 390 px.

## Local deployment rehearsal

The production build now runs through a direct Node HTTPS listener and the Expo server adapter. The release adds a restricted API identity, a separate worker identity, bounded PostgreSQL timeouts, and migration 004 for completed worker passes. The worker cannot insert user commands and the API cannot write market prices. The guards serve a reviewed set of client asset types, strip forwarded IP headers and reject untrusted origins, excessive request bodies and unexpected hosts before session lookup.

The local rehearsal used a disposable PostgreSQL 14 cluster, SQLite, a self-signed TLS certificate and simulated quotes. It ran migrations twice, rejected the database owner at API startup, checked prohibited operations and rejected a second worker. Eight identical buys produced one fill. A 1.5 ETH sell filled across two quotes with the worker completing the remainder. The session survived an API restart. Stopping the worker made the market probe fail and blocked new fills while cancellation remained available. Both backups restored and the restored ledger reconciled. An additional browser check completed guest sign-in, dashboard loading, a stock order and reload at 1360 and 390 px over HTTPS.

The deployment gate is separate from the earlier load measurements. The follow-up mixed stress run on a busy host recorded 727 requests/s with 52 ms p95 and 194 ms p99. All 2,048 unique postings reconciled. During concurrent testing a page-history fixture outlived its one market quote. That fixture now seeds on a fixed test clock and verifies every fill. The deployment rehearsal still tests real-time quote expiry with a stopped worker. The rehearsal does not exercise real certificate issuance, Linux service supervision, remote PostgreSQL TLS or a public market feed.

## Release boundaries

See the [production deployment guide](deployment.md) for the isolated HTTPS rehearsal, service configuration, role grants and recovery steps.

- Use a supervised worker and persistent single-host API. Load-test the actual ingress, connection pool, active accounts and reconnect storms on dedicated hardware. Set latency and stale-feed alarms before widening access. Keep PostgreSQL lock and statement timeouts within the client retry budget.
- Recheck role grants on the target database. Verify encrypted off-host recovery and retention. Minute marks can grow by about 525,600 rows per account per year, plus trade and transfer snapshots. Plan partitioning and storage before scaling.
- Local tests use mock provider responses. Verify feed entitlements, coverage, time alignment and exceptional market closures before choosing an external feed. Keep each scenario in its own database.
- Exercise passkey enrollment, physical devices, signed builds and sustained background recovery before public distribution. The simulator has no cash rails or live execution path.
