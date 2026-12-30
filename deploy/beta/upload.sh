#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${RAILWAY_PROJECT_ID:?}" "${RAILWAY_SERVICE_ID:?}"
bundle=$(mktemp -d)
trap 'rm -r "$bundle"' EXIT
# Explicit allowlist keeps private files, local databases and build products out.
tar cf - package.json pnpm-lock.yaml src/server src/trading src/app/api/paper+api.ts \
  scripts/{production,paper-worker.mjs,migrate-auth.mjs,migrate-paper.mjs} migrations \
  deploy/{beta,grants.sql} | tar xf - -C "$bundle"
cp deploy/beta/Dockerfile "$bundle/"
railway up "$bundle" --path-as-root --project "$RAILWAY_PROJECT_ID" --service "$RAILWAY_SERVICE_ID" --environment production --detach
