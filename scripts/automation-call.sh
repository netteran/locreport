#!/usr/bin/env bash
# Calls one scheduled-job route for .github/workflows/ingest.yml and prints its
# JSON answer on stdout. Exits non-zero (with the answer on stderr) on failure.
#
#   scripts/automation-call.sh <path[?query]> [json body]
#
# RUN_ON_RUNNER=1 runs the route's own code on this GitHub Actions runner
# (scripts/run-route.ts), so it uses none of Vercel's Hobby CPU or memory.
# Otherwise it POSTs to https://locreport.com as before.
set -uo pipefail
TARGET="$1"
BODY="${2:-}"

if [ "${RUN_ON_RUNNER:-}" = "1" ]; then
  RESPONSE="$(npx --no-install tsx scripts/run-route.ts "$TARGET" "$BODY")"
  STATUS=$?
else
  : "${VERCEL_AUTOMATION_SECRET:?Add the VERCEL_AUTOMATION_SECRET repository secret}"
  ARGS=(--silent --show-error --fail-with-body --max-time 300 -X POST "https://locreport.com$TARGET"
    -H "Authorization: Bearer $CRON_SECRET"
    -H "x-automation-secret: $VERCEL_AUTOMATION_SECRET"
    -H "Content-Type: application/json")
  if [ -n "$BODY" ]; then ARGS+=(-d "$BODY"); fi
  RESPONSE="$(curl "${ARGS[@]}")"
  STATUS=$?
fi

if [ "$STATUS" -ne 0 ]; then
  printf '%s\n' "$RESPONSE" >&2
  if [ "${RUN_ON_RUNNER:-}" = "1" ]; then
    echo "::error::$TARGET failed on the runner; see the log above." >&2
  else
    echo "::error::Automation request failed; check the HTTP status above and the Vercel Firewall exception." >&2
  fi
  exit 1
fi
if ! printf '%s' "$RESPONSE" | jq -e -s 'length == 1 and (.[0] | type == "object")' >/dev/null 2>&1; then
  printf '%s\n' "$RESPONSE" >&2
  echo "::error::Expected a JSON object; check Vercel Firewall for a security challenge." >&2
  exit 1
fi
printf '%s\n' "$RESPONSE"
