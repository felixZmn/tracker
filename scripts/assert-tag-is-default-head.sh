#!/usr/bin/env bash
# Newly pushed vX.Y.Z tags must point at the current default-branch tip.
# Retries (GITHUB_RUN_ATTEMPT > 1) skip the compare so a later main still retries.
# Usage: assert-tag-is-default-head.sh
set -euo pipefail

ATTEMPT="${GITHUB_RUN_ATTEMPT:-1}"
if [ "$ATTEMPT" -gt 1 ]; then
  echo "retry: skipping default-branch tip check (GITHUB_RUN_ATTEMPT=${ATTEMPT})"
  exit 0
fi

SHA="${GITHUB_SHA:-}"
if [ -z "$SHA" ]; then
  echo "error: GITHUB_SHA required" >&2
  exit 1
fi

if git remote get-url origin >/dev/null 2>&1; then
  git fetch --no-tags origin "+refs/heads/main:refs/remotes/origin/main" >/dev/null 2>&1 \
    || git fetch --no-tags origin "+refs/heads/master:refs/remotes/origin/master" >/dev/null 2>&1 \
    || true
fi

TIP=""
if git rev-parse --verify origin/main >/dev/null 2>&1; then
  TIP="$(git rev-parse origin/main)"
elif git rev-parse --verify origin/master >/dev/null 2>&1; then
  TIP="$(git rev-parse origin/master)"
else
  echo "error: cannot resolve origin/main or origin/master" >&2
  exit 1
fi

if [ "$SHA" != "$TIP" ]; then
  echo "error: GITHUB_SHA ${SHA} is not the default-branch tip ${TIP}" >&2
  exit 1
fi
