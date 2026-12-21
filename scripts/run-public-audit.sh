#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
sha=$(git rev-parse HEAD)
report=test-results/public-http.json

mkdir -p test-results
exec 9>test-results/public-audit.lock
if flock -n -E 75 9; then
  :
else
  status=$?
  printf 'public-audit sha=%s lock_status=%s\n' "$sha" "$status"
  exit "$status"
fi

printf 'public-audit start=%s sha=%s\n' "$(date -u +%FT%TZ)" "$sha"
rm -f -- "$report"
status=0
timeout --kill-after=5s 120s node ./node_modules/@playwright/test/cli.js test \
  --config playwright.public.config.ts || status=$?
printf 'public-audit end=%s sha=%s exit=%s\n' "$(date -u +%FT%TZ)" "$sha" "$status"

if [ -f "$report" ]; then
  node -e 'const { stats } = require("./test-results/public-http.json"); console.log(JSON.stringify(stats));'
  if [ "$status" -le 1 ]; then
    printf 'public-audit issue_mode=dry-run\n'
    node scripts/publish-public-audit-issues.mjs "$report" "$sha"
  fi
fi
exit "$status"
