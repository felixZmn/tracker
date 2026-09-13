# Contract: Chart.yaml gates

## Tag gate (`scripts/assert-release-tag.sh`)

**Input**: tag name `vX.Y.Z`, repo root with `charts/tracker/Chart.yaml`.

**Success stdout**: `X.Y.Z` (semver only).

**Exit 0** iff:

- Tag matches `^v[0-9]+\.[0-9]+\.[0-9]+$` (reject `chart-*` and all other names)
- `version:` field (first) equals `X.Y.Z`
- `appVersion:` field equals `X.Y.Z` (quotes optional)

**Exit ≠ 0** otherwise (message on stderr, no secrets).

This script is the only tag parser CI invokes. `scripts/parse-git-tag.sh` MUST use the same `vX.Y.Z` rule or be deleted if unused.

## Tip gate (`scripts/assert-tag-is-default-head.sh`)

**Input**: `GITHUB_SHA`, remote default branch (`main` then `master`).

**Exit 0** iff `GITHUB_SHA` equals the fetched default-branch tip.

**Skip (exit 0 without compare)** when `GITHUB_RUN_ATTEMPT` is set and greater than `1`.

## PR chart-source gate (`scripts/assert-chart-yaml-bumped.sh`)

**Input**: merge-base ref (PR base) and HEAD.

**Chart source paths**: files under `charts/tracker/` except:

- `charts/tracker/Chart.yaml`
- `charts/tracker/Chart.lock`
- `charts/tracker/charts/**` (Helm dep cache)

**Exit 0** if no chart-source paths changed.

**Exit 0** if chart-source paths changed **and** both `version` and `appVersion` on HEAD differ from merge-base **and** HEAD `version == appVersion`.

**Exit ≠ 0** if chart-source paths changed and either field is unchanged vs base, or the two fields differ from each other on HEAD.

Application/dependency PRs that do not change chart-source paths are out of this script’s scope (must not fail it).
