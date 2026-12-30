# Summit Paper private iOS beta

The Expo project is `@drewsepeczi/summit-paper`. The iOS bundle is `com.drewsepeczi.summitpaper`. Only the `testflight` profile enables the private portfolio login. Keep that profile pointed at the dedicated Railway HTTPS origin in eas.json. The ordinary web app and local guest sessions use their existing auth flows.

## Server

This is a small, single-user deployment. One Railway service runs an API, a market worker and PostgreSQL 15. A single persistent volume mounted at `/data` holds the PostgreSQL cluster, SQLite account database and session signing secret. Distinct Linux identities authenticate over a private PostgreSQL socket. No database port is exposed. Keep exactly one replica and turn sleeping off so pending orders can execute while the phone is disconnected. The service is metered.

The private API expects Railway to terminate HTTPS and serve the generated public domain on port 8080. It allows only the native login, session, profile update, sign-out and trading endpoints. Public registration, guest login and browser pages are unavailable. The service uses a shared rate limit for this single tester. The normal production HTTPS server retains its separate certificate requirements.

On a fresh volume set a random, unique `SUMMIT_BOOTSTRAP_PASSWORD` of at least 20 characters through Railway secret management. Keep the code in private storage. The initializer creates the single portfolio identity once. Changing the bootstrap value does not change an existing account. There is no self-service password reset. Never ship this value in an Expo public variable, commit it, or add it to logs.

For an approved deployment, set `RAILWAY_PROJECT_ID` and `RAILWAY_SERVICE_ID` to the private beta project and service. Run `bash deploy/beta/upload.sh` from the repository. The script uploads an explicit subset of the project. Use `/readyz` for the Railway health check and verify `/marketz` separately after the worker starts. Verify sign-in, portfolio recovery and fresh quotes after a redeploy.

This profile has a single point of failure and brief deploy downtime. Monitor volume usage as minute candles and valuation history accumulate. Before replacing the volume or upgrading PostgreSQL, back up both databases and the persistent session secret and verify restoration. Do not delete the volume to resolve a failed startup.

## iOS release

Run pnpm test, Expo typecheck and lint, pnpm production:build and pnpm production:verify. The verifier exercises private beta initialization, endpoint restrictions, onboarding and recovery in disposable databases. Inspect the EAS archive for credentials and confirm the included build allowance before starting a cloud build.

Use the personal Apple Developer team and the existing App Store Connect app in eas.json. Complete Apple login and two-factor authentication privately. Reuse a valid distribution certificate. Keep the provisioning profile specific to the Summit Paper bundle. Do not revoke credentials belonging to other apps.

```sh
npx eas-cli@latest credentials:configure-build --platform ios --profile testflight
npx eas-cli@latest build --platform ios --profile testflight --non-interactive --freeze-credentials
npx eas-cli@latest submit --platform ios --profile testflight --id "$VERIFIED_BUILD_ID"
```

Verify the exact build ID, source revision and bundle before submitting. In App Store Connect confirm processing, compliance and internal tester availability. Use only the account owner for this private beta. Do not enable an external testing link or submit for public distribution.
