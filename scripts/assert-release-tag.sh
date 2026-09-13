#!/usr/bin/env bash
# Assert git tag vX.Y.Z matches charts/tracker/Chart.yaml version and appVersion.
# Prints the semver on success (for use as VERSION=).
# Usage: assert-release-tag.sh [tag-name]
set -euo pipefail

ROOT="${TRACKER_ROOT:-$(CDPATH="" cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
TAG="${1:-${GITHUB_REF_NAME:-}}"

if [ -z "$TAG" ]; then
  echo "error: tag name required (e.g. v1.2.3)" >&2
  exit 1
fi

if [[ ! "$TAG" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
  echo "error: tag '${TAG}' must match vX.Y.Z (strict semver); chart-* tags are unsupported" >&2
  exit 1
fi

EXPECTED="${BASH_REMATCH[1]}"
CHART_YAML="${ROOT}/charts/tracker/Chart.yaml"
if [ ! -f "$CHART_YAML" ]; then
  echo "error: missing ${CHART_YAML}" >&2
  exit 1
fi

chart_field() {
  local field="$1"
  grep -E "^${field}:" "$CHART_YAML" | head -1 | awk '{print $2}' | tr -d '"'
}

VERSION="$(chart_field version)"
APP_VERSION="$(chart_field appVersion)"

if [ -z "$VERSION" ] || [ -z "$APP_VERSION" ]; then
  echo "error: could not read version and appVersion from Chart.yaml" >&2
  exit 1
fi

if [ "$EXPECTED" != "$VERSION" ] || [ "$EXPECTED" != "$APP_VERSION" ]; then
  echo "error: tag semver '${EXPECTED}' does not match Chart.yaml version='${VERSION}' appVersion='${APP_VERSION}'" >&2
  exit 1
fi

echo "$EXPECTED"
