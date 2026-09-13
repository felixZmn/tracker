#!/usr/bin/env bash
# PR gate: chart-source changes (not Chart.yaml / Chart.lock / vendored deps) must bump
# both Chart.yaml version and appVersion vs the merge-base, and keep them equal.
# Usage: assert-chart-yaml-bumped.sh <merge-base-sha>
set -euo pipefail

ROOT="${TRACKER_ROOT:-$(CDPATH="" cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
BASE="${1:-}"

if [ -z "$BASE" ]; then
  echo "error: merge-base sha required" >&2
  exit 1
fi

cd "$ROOT"

if ! git cat-file -e "${BASE}^{commit}" 2>/dev/null; then
  echo "error: merge-base '${BASE}' is not a commit in this repository" >&2
  exit 1
fi

chart_field_from() {
  local src="$1"
  local field="$2"
  echo "$src" | grep -E "^${field}:" | head -1 | awk '{print $2}' | tr -d '"'
}

CHANGED="$(git diff --name-only "${BASE}...HEAD" -- charts/tracker/ || true)"
requires_bump=false
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    charts/tracker/Chart.yaml | charts/tracker/Chart.lock) continue ;;
    charts/tracker/charts | charts/tracker/charts/*) continue ;;
    charts/tracker/*) requires_bump=true ;;
  esac
done <<< "$CHANGED"

if [ "$requires_bump" != "true" ]; then
  exit 0
fi

HEAD_YAML="$(cat "${ROOT}/charts/tracker/Chart.yaml")"
BASE_YAML="$(git show "${BASE}:charts/tracker/Chart.yaml" 2>/dev/null || true)"

HEAD_VERSION="$(chart_field_from "$HEAD_YAML" version)"
HEAD_APP="$(chart_field_from "$HEAD_YAML" appVersion)"
BASE_VERSION="$(chart_field_from "$BASE_YAML" version)"
BASE_APP="$(chart_field_from "$BASE_YAML" appVersion)"

if [ -z "$HEAD_VERSION" ] || [ -z "$HEAD_APP" ]; then
  echo "error: could not read version and appVersion from HEAD Chart.yaml" >&2
  exit 1
fi

if [ "$HEAD_VERSION" != "$HEAD_APP" ]; then
  echo "error: Chart.yaml version '${HEAD_VERSION}' != appVersion '${HEAD_APP}'" >&2
  exit 1
fi

if [ "$HEAD_VERSION" = "$BASE_VERSION" ] || [ "$HEAD_APP" = "$BASE_APP" ]; then
  echo "error: chart sources changed but Chart.yaml version/appVersion were not both bumped vs merge-base (base version='${BASE_VERSION}' appVersion='${BASE_APP}', head version='${HEAD_VERSION}' appVersion='${HEAD_APP}')" >&2
  exit 1
fi
