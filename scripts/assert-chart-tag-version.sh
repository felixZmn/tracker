#!/usr/bin/env bash
# Assert git tag chart-X.Y.Z matches charts/tracker/Chart.yaml version.
# Prints the semver on success (for use as VERSION=).
set -euo pipefail

ROOT="$(CDPATH="" cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TAG="${1:-${GITHUB_REF_NAME:-}}"

if [ -z "$TAG" ]; then
  echo "error: chart tag required (e.g. chart-0.1.0)" >&2
  exit 1
fi

if [[ ! "$TAG" =~ ^chart-[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "error: tag '${TAG}' must match chart-X.Y.Z (strict semver)" >&2
  exit 1
fi

EXPECTED="${TAG#chart-}"
CHART_YAML="${ROOT}/charts/tracker/Chart.yaml"
if [ ! -f "$CHART_YAML" ]; then
  echo "error: missing ${CHART_YAML}" >&2
  exit 1
fi

ACTUAL="$(grep -E '^version:' "$CHART_YAML" | head -1 | awk '{print $2}' | tr -d '"')"
if [ -z "$ACTUAL" ]; then
  echo "error: could not read version from Chart.yaml" >&2
  exit 1
fi

if [ "$EXPECTED" != "$ACTUAL" ]; then
  echo "error: tag semver '${EXPECTED}' does not match Chart.yaml version '${ACTUAL}'" >&2
  exit 1
fi

echo "$EXPECTED"
