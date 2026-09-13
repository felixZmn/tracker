# Tasks: Automated Release Process

**Input**: Design documents from `/specs/017-automated-release-process/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: No new money-math or expense-authz paths. Packaging verification is mandatory (constitution IV / plan): workflow-shape Vitest, Bash gate fixtures, existing `packaging-authz` + helm-template matrix remain on CI. Write gate tests so they fail before the scripts/workflows exist.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project at repository root: `.github/workflows/`, `scripts/`, `charts/tracker/`, `tests/chart/`

---

## Phase 1: Foundational (Blocking Prerequisites)

**Purpose**: Shared Bash gates from `specs/017-automated-release-process/contracts/chart-yaml-gate.md` that every tag publish and later PR check will call. `assert-release-tag.sh` is the only tag parser CI uses (`chart-*` rejected there; `parse-git-tag.sh` matches that rule or is deleted).

**⚠️ CRITICAL**: No user-story workflow work until these scripts exist and fixture tests cover pass/fail

- [X] T001 Create `scripts/assert-release-tag.sh` that requires tag `vX.Y.Z` (reject `chart-*` and all other names) and `charts/tracker/Chart.yaml` `version` **and** `appVersion` both equal `X.Y.Z`; print `X.Y.Z` on success. Restrict `scripts/parse-git-tag.sh` to the same `vX.Y.Z` / `kind=app` rule, or delete it if nothing else calls it
- [X] T002 [P] Create `scripts/assert-tag-is-default-head.sh` that fetches `origin/main` (fallback `origin/master`) and requires `GITHUB_SHA` equal the tip; skip compare when `GITHUB_RUN_ATTEMPT` > 1
- [X] T003 Add failing-then-passing fixture tests for T001 in `tests/chart/chart-yaml-gate.test.ts` (match, version-only mismatch, appVersion mismatch, `chart-*` tag, quoted `appVersion`)
- [X] T004 [P] Add fixture tests for T002 in `tests/chart/tag-tip-gate.test.ts` covering tip match, tip mismatch, and `GITHUB_RUN_ATTEMPT=2` skip
- [X] T005 Delete `scripts/assert-chart-tag-version.sh` after T001 exists (no remaining callers)

**Checkpoint**: `pnpm exec vitest run tests/chart/chart-yaml-gate.test.ts tests/chart/tag-tip-gate.test.ts` is green; `./scripts/assert-release-tag.sh v<current Chart.yaml>` succeeds on this checkout

---

## Phase 2: User Story 1 - One version tag publishes image and chart (Priority: P1) 🎯 MVP

**Goal**: Pushing `vX.Y.Z` at the default-branch tip runs existing app CI, publishes `ghcr.io/<owner>/tracker:X.Y.Z`, then publishes OCI chart `X.Y.Z` that defaults to that image. No second tag. `chart-release.yml` is gone.

**Independent Test**: `pnpm exec vitest run tests/chart/tag-driven-release.test.ts` — `ci.yml` has `helm push` on `v*.*.*` only, no `chart-release.yml`, gates invoked before publish. Manual: tag matching Chart.yaml on default tip (see `specs/017-automated-release-process/quickstart.md` §4).

### Tests for User Story 1

- [X] T006 [P] [US1] Rewrite `tests/chart/tag-driven-release.test.ts` to assert: no `.github/workflows/chart-release.yml`; `ci.yml` still has `v*.*.*` tags and ghcr; **no** `chart-*.*.*` trigger; chart publish (`helm push`) exists in `ci.yml`; no branch `paths:` auto-publish; `assert-release-tag.sh` and `assert-tag-is-default-head.sh` are referenced; image `push` and `helm push` are not enabled for `pull_request` events

### Implementation for User Story 1

- [X] T007 [US1] On tag refs in `.github/workflows/ci.yml`, run `scripts/assert-release-tag.sh` **before** registry login / image push (fail the workflow on mismatch; do not echo tokens)
- [X] T008 [US1] On tag refs in `.github/workflows/ci.yml`, run `scripts/assert-tag-is-default-head.sh` **before** registry login / image push (same fail / no-token-echo rules as T007)
- [X] T009 [US1] Add a `chart` job in `.github/workflows/ci.yml` that `needs: image`, runs only when the ref is `refs/tags/vX.Y.Z`, uses `azure/setup-helm@v5` v4.2.4, re-runs `assert-release-tag.sh`, `sed`s packaged `charts/tracker/values.yaml` `image.registry` / `image.repository` / `image.tag` (`tag: X.Y.Z`), `helm dependency update`, `helm package`, `helm push` to `oci://ghcr.io/<owner>/charts` using `GITHUB_TOKEN` (same login pattern as deleted chart-release)
- [X] T010 [US1] Delete `.github/workflows/chart-release.yml`
- [X] T011 [US1] Include `tests/chart/tag-driven-release.test.ts`, `tests/chart/chart-yaml-gate.test.ts`, and `tests/chart/tag-tip-gate.test.ts` in the packaging Vitest invocation in `.github/workflows/ci.yml` `app` job
- [X] T012 [US1] Deepen tag-job checkout in `.github/workflows/ci.yml` (`fetch-depth: 0` and fetch default branch) so T002 can see `origin/main` or `origin/master`

**Checkpoint**: T006 tests pass; `ci.yml` is the only publisher; PR/branch still `push=false` for images; helm-template matrix job unchanged

---

## Phase 3: User Story 2 - Chart.yaml bump during development (Priority: P1)

**Goal**: PRs that change chart sources (not Chart.yaml-only / lock / vendored deps) must bump both Chart.yaml fields vs the PR base. App and Renovate PRs without chart-source diffs are not rejected.

**Independent Test**: Fixture tests in `tests/chart/chart-yaml-gate.test.ts` — template change without bump fails; app-only tree passes; Chart.yaml-only bump passes. Script is invoked on `pull_request` in `ci.yml`.

### Tests for User Story 2

- [X] T013 [P] [US2] Extend `tests/chart/chart-yaml-gate.test.ts` with temp git/worktree fixtures for `scripts/assert-chart-yaml-bumped.sh`: chart template change without bump → fail; both fields bumped and equal → pass; app-only files → pass; Chart.yaml-only → pass; `version` bumped but `appVersion` stale → fail

### Implementation for User Story 2

- [X] T014 [US2] Implement `scripts/assert-chart-yaml-bumped.sh` per `specs/017-automated-release-process/contracts/chart-yaml-gate.md` (diff merge-base…HEAD; ignore `Chart.yaml`, `Chart.lock`, `charts/tracker/charts/**`)
- [X] T015 [US2] Invoke `scripts/assert-chart-yaml-bumped.sh` on `pull_request` in the `.github/workflows/ci.yml` `app` job using `github.event.pull_request.base.sha` as merge-base; skip on tag/branch-only events

**Checkpoint**: Chart-touching PRs cannot merge without a Chart.yaml bump; dependency PRs that do not touch `charts/tracker/` stay automerge-eligible

---

## Phase 4: User Story 3 - Consuming chart uses the new image (Priority: P2)

**Goal**: Packaged chart version `X.Y.Z` defaults to image tag `X.Y.Z`. Operator docs describe one tag, same install contract (private OCI, secrets, ClusterIP defaults).

**Independent Test**: Helm template shows default image tag = Chart `appVersion`. README/NOTES no longer describe `chart-*` tags.

### Tests for User Story 3

- [X] T016 [P] [US3] Add an assertion in `tests/chart/helm-template-matrix.sh` that default `image.tag` empty falls back to `.Chart.AppVersion` via `charts/tracker/templates/_helpers.tpl` (already the helper; lock it so it cannot regress)

### Implementation for User Story 3

- [X] T017 [P] [US3] Replace dual-tag **Versioning** in `charts/tracker/README.md` with: bump both Chart.yaml fields, merge to default branch, `git tag vX.Y.Z && git push origin vX.Y.Z`; document retry as workflow re-run
- [X] T018 [P] [US3] Update `charts/tracker/templates/NOTES.txt` to drop “separate manual tags (v* / chart-*)”
- [X] T019 [P] [US3] Update root `README.md` so releases are described as one `vX.Y.Z` image+chart publish (not merge-auto and not two tags)

**Checkpoint**: Docs match the spec walkthrough; default install still ClusterIP + bundled DB; no new consumer-repo contract; packaged `image.tag: X.Y.Z` is set in the T009 chart job

---

## Phase 5: User Story 4 - Failed publishes and idempotent retry (Priority: P2)

**Goal**: Partial failure is a failed workflow (no success without both artifacts). Re-run the **same** tag: missing artifacts publish; same digest/chart skip; different content at `X.Y.Z` fails without overwrite.

**Independent Test**: `tests/chart/tag-driven-release.test.ts` asserts workflow/scripts contain skip-if-same and fail-if-different steps; `chart` job `needs: image`; `cancel-in-progress` remains false for tags.

### Tests for User Story 4

- [X] T020 [P] [US4] Extend `tests/chart/tag-driven-release.test.ts` to require: tag concurrency does not cancel in progress; chart job `needs: image`; comments or steps mentioning digest compare / `helm pull` / sha256 of `.tgz` before `helm push`; no `--force` overwrite

### Implementation for User Story 4

- [X] T021 [US4] In `.github/workflows/ci.yml` `image` job on tag: after build, inspect remote `ghcr.io/<owner>/tracker:X.Y.Z`; skip push if digest matches; **fail** if digest differs; push if missing (keep `sha-<short>` on first push). The same skip/fail/push rules apply if another run for `X.Y.Z` is in flight (do not overwrite a different digest)
- [X] T022 [US4] In `.github/workflows/ci.yml` `chart` job: `helm pull` existing `X.Y.Z` when present; compare **sha256 of this run’s packaged `.tgz` to the pulled artifact**; skip `helm push` if hashes match; **fail** if they differ; push if missing; do not advertise success if image for this release is unavailable. Concurrent runs for the same `X.Y.Z` MUST use these same skip/fail rules (no overwrite of a different sha256)
- [X] T023 [US4] Ensure `chart` job is skipped or fails when `image` failed so a chart cannot be published without a matching image (`needs: image` already; add an explicit image-available check if the skip-push path can leave image missing)

**Checkpoint**: Retry path is same-tag re-run; overwrite of a different `X.Y.Z` is impossible; first-time publish still pushes both

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Keep 006 docs honest; prove quickstart locally; auth packaging and publish rights unchanged

- [X] T024 [P] Verify `specs/006-helm-k8s-deploy/contracts/oci-artifacts.md` points at `specs/017-automated-release-process/contracts/oci-artifacts.md`; fix the relative link if broken
- [X] T025 [P] Keep `tests/integration/packaging-authz.test.ts` and `tests/unit/health.test.ts` in the `.github/workflows/ci.yml` packaging Vitest list (SR-004 / existing SC)
- [X] T026 [P] [SR-001 / SC-006] Document in `specs/017-automated-release-process/quickstart.md` a GitHub ruleset that restricts creating `v*` tags to maintainers. (The `pull_request` must-not-publish policy test lives in T006 on `tests/chart/tag-driven-release.test.ts`.)
- [X] T027 [SR-005] Add `tests/chart/chart-values-secrets.test.ts` that committed `charts/tracker/values.yaml` (and the chart-job `sed` in `.github/workflows/ci.yml`) does not introduce real DB passwords, OIDC client secrets, or dockerconfigjson payloads — empty/placeholder defaults only. Include this file in the `ci.yml` `app` job Vitest list (after T011)
- [X] T028 Run `specs/017-automated-release-process/quickstart.md` sections 1–3 locally (`pnpm exec vitest` gates + `assert-release-tag.sh` against current Chart.yaml) and fix any drift
- [X] T029 Confirm `.github/workflows/ci.yml` logs never echo `GITHUB_TOKEN` / helm password (grep the workflow); registry login stays stdin

---

## Dependencies & Execution Order

### Phase Dependencies

- **Foundational (Phase 1)**: No dependencies — start immediately; BLOCKS all user stories
- **User Story 1 (Phase 2)**: Depends on Foundational — MVP
- **User Story 2 (Phase 3)**: Depends on Foundational; uses `ci.yml` after US1 to add the PR step (do not parallelize T015 with T007–T012)
- **User Story 3 (Phase 4)**: Docs [P] can start after Foundational; packaged `image.tag` is set in T009
- **User Story 4 (Phase 5)**: Depends on US1 chart job existing (T009)
- **Polish (Phase 6)**: After desired stories; T028 after gates and tests exist

### User Story Dependencies

- **User Story 1 (P1)**: After Phase 1 — MVP (single tag publish)
- **User Story 2 (P1)**: After US1 workflow file is the live publisher (`ci.yml`)
- **User Story 3 (P2)**: Docs independent of US2; packaged tag depends on US1
- **User Story 4 (P2)**: After US1; tightens publish steps, does not change the tag trigger

### Within Each User Story

- Tests listed first; implement until those tests pass
- Do not edit `.github/workflows/ci.yml` in two parallel tasks

### Parallel Opportunities

- T002 [P] vs T001 (different scripts)
- T003 after T001; T004 after T002 (different test files — [P] with each other)
- T006 [P] first; T007–T012 only after T006 exists (TDD)
- T017, T018, T019 [P] docs
- T024, T025, T026 [P] polish; T027 after T011 (adds a Vitest file to `ci.yml`)

---

## Parallel Example: User Story 3

```bash
# Docs in parallel (different files):
Task: "Replace dual-tag Versioning in charts/tracker/README.md"
Task: "Update charts/tracker/templates/NOTES.txt"
Task: "Update root README.md release sentence"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 (gate scripts + fixture tests)
2. Phase 2: rewrite tag-driven tests, unify `ci.yml`, delete `chart-release.yml`
3. **STOP**: Vitest policy tests green; optional real `vX.Y.Z` on default tip per quickstart §4

### Incremental Delivery

1. Foundational → gates callable
2. US1 → one-tag publish (MVP)
3. US2 → PR Chart.yaml enforcement
4. US3 → consumer-facing docs + default image tag locked
5. US4 → idempotent retry / no overwrite
6. Polish → quickstart §1–3, publish-rights docs, values secrets test

### Parallel Team Strategy

With two people after Phase 1: one owns US1+US4 (`ci.yml`); the other owns US2 scripts/tests and US3 docs (merge US2 `ci.yml` PR step after US1 lands).

---

## Notes

- [P] = different files, no incomplete dependencies
- `ci.yml` is a serialization point (US1 → US2 PR step → US4 idempotent)
- Do not resurrect `chart-*` tags
- Commit after each task or logical group
- Suggested MVP: Phases 1–2 only
