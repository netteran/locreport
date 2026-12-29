#!/usr/bin/env bash
# Vercel "Ignored Build Step" (vercel.json → ignoreCommand).
# Exit 0 = skip this deployment, exit 1 = build it.
#
# Why: every production deploy starts Vercel's ISR cache empty, so crawlers then
# regenerate (and Hobby bills as ISR writes and Active CPU) every page they
# revisit. ~90 deploys in Nov 2026 made that a large share of both budgets.
# Commits that change only things the site never serves — workflows, tests,
# docs, SQL migrations, job scripts, Markdown notes — don't need a deploy.
#
# Any doubt (first deploy, the previous commit missing from the shallow clone,
# a git error) builds, so a real change can never be skipped by accident.
set -u

# Production is never deployed by a merge (vercel.json turns that off for main),
# only on purpose: deploy.yml, which has already checked for site changes, its
# "force" option, or Redeploy in the dashboard. A redeploy of the same commit is
# how a changed environment variable goes live, so it must not be skipped.
if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "Production deploy requested on purpose: building."
  exit 1
fi

PREV="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$PREV" ]; then
  echo "No previous deployment to compare with: building."
  exit 1
fi
if ! git cat-file -e "$PREV^{commit}" 2>/dev/null; then
  git fetch --quiet --depth=200 origin "${VERCEL_GIT_COMMIT_REF:-HEAD}" 2>/dev/null || true
fi
if ! CHANGED="$(git diff --name-only "$PREV" HEAD 2>/dev/null)"; then
  echo "Could not compare with $PREV: building."
  exit 1
fi

RUNTIME="$(printf '%s\n' "$CHANGED" | bash "$(dirname "$0")/site-files.sh")"
if [ -z "$RUNTIME" ]; then
  echo "Only non-site files changed since $PREV; skipping this deployment:"
  printf '%s\n' "$CHANGED" | sed 's/^/  /'
  exit 0
fi
echo "Site files changed since $PREV: building."
printf '%s\n' "$RUNTIME" | head -20 | sed 's/^/  /'
exit 1
