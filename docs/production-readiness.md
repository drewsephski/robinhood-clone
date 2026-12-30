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

## Validation

Run `pnpm paper:local`, `pnpm test`, `pnpm stress:paper` and `pnpm paper:audit`. The database integration and stress suites create private schemas on the helper and drop them in cleanup. The audit command reads the configured portfolio database. For full application checks use a separate database and SUMMIT_DATA_DIR.

The local run used the private PostgreSQL 14 socket, Node 26, Expo SDK 58 and simulated quotes. Timing depends heavily on competing workloads. These are observations from individual runs.

| Check | Observed result |
| --- | --- |
| Application tests | 33 passed across auth, market, legacy, provider, execution and database suites. Includes the $8,565.90 increase after a $1 NVDA move. |
| Deterministic model | 250,000 operations, 120,732 executions. Independent BigInt checks for rounded notional, signed cash, proportional basis, units and realized income. No unexplained drift. |
| Direct database load | 32 concurrent callers on eight connections. 4,096 requests including retries yielded 2,048 commands and 2,048 non-opening postings. An initial run took 5.57 s with 71 ms p95. A second run under severe host contention took 126.52 s with 2,039 ms p95 and 3,839 ms p99. |
| Reservations | 64 contenders for the same shares produced one working ticket. 32 copies of a cancellation released it once. |
| Worker | 128 resting limits crossed, partially filled, received a duplicate tick and completed on the next quote. The three passes took 430 ms combined on the contended run. |
| Chart history | Over 525,600 marks downsampled to 180 points in 4–103 ms across the two runs, preserving net transfers and the final mark. |
| Local HTTP exercise | Six isolated guest sessions and six streams, 120 concurrent authenticated requests including retries, 60 filled orders. Matching final revisions and histories. 1.71 s total submit time and 1.58 s p95. Guest creation was paced after the shared Better Auth limiter returned HTTP 429. |
| Recovery | Restored a local pre-003 Postgres dump into a disposable database, migrated and reconciled it. Tested resuming partial fills from a fresh Node process. In a separate three-tick replay, stopped after publishing the only marketable tick and before processing it. Restarting twice produced one fill and exactly 66 bars across 22 symbols. |

Expo lint and typecheck passed. Local exports succeeded for web, Android and iOS. Automated desktop and phone-width web flows verified a market purchase, resting limit and cancellation with another client observing the reservation and release. Alerts, recurring schedules, history and candles were exercised. The configured auth secret was absent from the exported client files. No iOS simulator was available.

The Android emulator showed system and Expo Go responsiveness warnings during startup. After reopening the app, the authenticated dashboard passed a running-app smoke check with reload disabled. Its screenshot revealed that remounting the balance with a fade on every quote could hide the amount. The final change keeps a single opaque text node and uses a small vertical movement, disabled during scrubbing and for reduced motion. The final web build retained that node at full opacity across six different values on each of two viewports, 1360 px with normal motion and 390 px with reduced motion. All platforms exported again. The final Android cold smoke attempt timed out starting Metro, so native verification of that last motion change remains open.

## Release boundaries

- Use a supervised worker and persistent single-host API. Load-test the actual ingress, connection pool, active accounts and reconnect storms on dedicated hardware. Set latency and stale-feed alarms before widening access. Keep PostgreSQL lock and statement timeouts within the client retry budget.
- Validate a restricted database role separately from the migration role. Verify off-host backup, auth SQLite restore and retention. Minute marks can grow by about 525,600 rows per account per year, plus trade and transfer snapshots. Plan partitioning and storage before scaling.
- Local tests use mock provider responses. Verify feed entitlements, coverage, time alignment and exceptional market closures before choosing an external feed. Keep each scenario in its own database.
- Exercise passkey enrollment, physical devices, signed builds and sustained background recovery before public distribution. The simulator has no cash rails or live execution path.
