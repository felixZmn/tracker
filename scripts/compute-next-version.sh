#!/usr/bin/env bash
# Compute the next release version from conventional commits since the last vX.Y.Z tag.
# Prints GitHub Actions-style outputs:
#   release=true|false
#   version=X.Y.Z   (only when release=true)
#   bump=major|minor|patch|none
#
# Env:
#   FORCE_BUMP=major|minor|patch  — force a bump even when paths would skip
#   GITHUB_SHA                    — commit to evaluate (default: HEAD)
#
# Usage: compute-next-version.sh
set -euo pipefail

ROOT="${TRACKER_ROOT:-$(CDPATH="" cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT"

SHA="${GITHUB_SHA:-HEAD}"
SHA="$(git rev-parse "${SHA}")"

emit() {
  printf '%s=%s\n' "$1" "$2"
}

# If HEAD (or GITHUB_SHA) already carries a vX.Y.Z tag, reuse it (idempotent retry).
EXISTING_TAG="$(git tag --points-at "${SHA}" | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1 || true)"
if [ -n "${EXISTING_TAG}" ]; then
  emit release true
  emit version "${EXISTING_TAG#v}"
  emit bump none
  exit 0
fi

LAST_TAG=""
if git describe --tags --match 'v[0-9]*.[0-9]*.[0-9]*' --abbrev=0 "${SHA}" >/dev/null 2>&1; then
  LAST_TAG="$(git describe --tags --match 'v[0-9]*.[0-9]*.[0-9]*' --abbrev=0 "${SHA}")"
fi

if [ -n "${LAST_TAG}" ]; then
  BASE_VERSION="${LAST_TAG#v}"
  mapfile -t COMMITS < <(git rev-list --no-merges --reverse "${LAST_TAG}..${SHA}")
else
  BASE_VERSION="0.0.0"
  mapfile -t COMMITS < <(git rev-list --no-merges --reverse "${SHA}")
fi

is_non_shipping_path() {
  local path="$1"
  case "$path" in
    specs/*|.cursor/*|.claude/*|.specify/*|tests/*|.github/*) return 0 ;;
    *.md) return 0 ;;
    *) return 1 ;;
  esac
}

# Returns 0 if the commit has at least one shipping path.
commit_has_shipping_paths() {
  local commit="$1"
  local paths
  mapfile -t paths < <(git diff-tree --no-commit-id --name-only -r "${commit}")
  local p
  for p in "${paths[@]}"; do
    [ -z "$p" ] && continue
    if ! is_non_shipping_path "$p"; then
      return 0
    fi
  done
  return 1
}

commit_has_skip_release() {
  local commit="$1"
  local msg
  msg="$(git log -1 --format='%B' "${commit}")"
  [[ "$msg" == *"[skip release]"* ]] || [[ "$msg" == *"[release skip]"* ]]
}

# Classify a single commit: major | minor | patch | skip
classify_commit() {
  local commit="$1"
  local subject body

  if commit_has_skip_release "${commit}"; then
    echo skip
    return
  fi

  if ! commit_has_shipping_paths "${commit}"; then
    echo skip
    return
  fi

  subject="$(git log -1 --format='%s' "${commit}")"
  body="$(git log -1 --format='%b' "${commit}")"

  # Store regexes in variables so bash does not misparse ')' inside [[ ]].
  local breaking_re='^[a-zA-Z]+([[:space:]]*\([^)]*\))?[[:space:]]*!:'
  local feat_re='^feat([[:space:]]*\([^)]*\))?[[:space:]]*:'

  # Breaking: type! / type (scope)!: or BREAKING CHANGE in body
  if [[ "$subject" =~ $breaking_re ]]; then
    echo major
    return
  fi
  if [[ "$body" == *"BREAKING CHANGE"* ]] || [[ "$body" == *"BREAKING-CHANGE"* ]]; then
    echo major
    return
  fi

  # Conventional feat → minor (accepts "feat:", "feat(scope):", "feat (scope):")
  if [[ "$subject" =~ $feat_re ]]; then
    echo minor
    return
  fi

  # Everything else with shipping paths (including Renovate free-form) → patch
  echo patch
}

rank() {
  case "$1" in
    major) echo 3 ;;
    minor) echo 2 ;;
    patch) echo 1 ;;
    *) echo 0 ;;
  esac
}

BUMP="none"
FORCE="${FORCE_BUMP:-}"

if [ -n "${FORCE}" ]; then
  case "${FORCE}" in
    major|minor|patch) BUMP="${FORCE}" ;;
    *)
      echo "error: FORCE_BUMP must be major, minor, or patch (got '${FORCE}')" >&2
      exit 1
      ;;
  esac
else
  for c in "${COMMITS[@]}"; do
    [ -z "$c" ] && continue
    kind="$(classify_commit "$c")"
    if [ "$(rank "$kind")" -gt "$(rank "$BUMP")" ]; then
      BUMP="$kind"
    fi
  done
fi

if [ "${BUMP}" = "none" ]; then
  emit release false
  emit version ""
  emit bump none
  exit 0
fi

IFS=. read -r MAJOR MINOR PATCH <<<"${BASE_VERSION}"
MAJOR="${MAJOR:-0}"
MINOR="${MINOR:-0}"
PATCH="${PATCH:-0}"

case "${BUMP}" in
  major)
    MAJOR=$((MAJOR + 1))
    MINOR=0
    PATCH=0
    ;;
  minor)
    MINOR=$((MINOR + 1))
    PATCH=0
    ;;
  patch)
    PATCH=$((PATCH + 1))
    ;;
esac

VERSION="${MAJOR}.${MINOR}.${PATCH}"
emit release true
emit version "${VERSION}"
emit bump "${BUMP}"
