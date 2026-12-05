# Implementation Plan: Auto-release on merge to main

**Branch**: `021-auto-release-on-main` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

## Summary

Replace manual Chart.yaml bumps + `git tag vX.Y.Z` with a push-to-main release pipeline: compute semver → publish image → publish chart → create tag/GitHub Release.

## Technical approach

| Piece | Approach |
|-------|----------|
| Version | `scripts/compute-next-version.sh` — conventional commits + path-based skip |
| Version storage | Git tag only; `helm package --version/--app-version` |
| Workflow | Single `.github/workflows/ci.yml` (no tag trigger) |
| Chart.yaml in tree | `0.0.0-dev` placeholder |
| Renovate | Unchanged config; Chart.yaml bump gate removed |

## Pipeline

```text
PR:     app → image-check → helm
main:   app → image-check → helm
        app → version → (if release) image → chart → finalize
```

## Key files

- `.github/workflows/ci.yml`
- `scripts/compute-next-version.sh`
- `tests/chart/compute-next-version.test.ts`
- `tests/chart/release-on-main.test.ts`
- `charts/tracker/Chart.yaml`

## Removed

- `scripts/assert-chart-yaml-bumped.sh`
- `scripts/assert-release-tag.sh`
- `scripts/assert-tag-is-default-head.sh`
- `tests/chart/chart-yaml-gate.test.ts`
- `tests/chart/tag-tip-gate.test.ts`
- `tests/chart/tag-driven-release.test.ts` (replaced by `release-on-main.test.ts`)
