#!/usr/bin/env bash
# Parse a git tag name into kind + version for workflows.
# Usage: parse-git-tag.sh [tag-name]
# Prints KEY=value lines: kind=app|chart, version=X.Y.Z
set -euo pipefail

TAG="${1:-${GITHUB_REF_NAME:-}}"
if [ -z "$TAG" ]; then
  echo "error: tag name required" >&2
  exit 1
fi

if [[ "$TAG" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
  echo "kind=app"
  echo "version=${BASH_REMATCH[1]}"
  exit 0
fi

if [[ "$TAG" =~ ^chart-([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
  echo "kind=chart"
  echo "version=${BASH_REMATCH[1]}"
  exit 0
fi

echo "error: unsupported tag '${TAG}' (expected vX.Y.Z or chart-X.Y.Z)" >&2
exit 1
