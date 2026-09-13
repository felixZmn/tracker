# Research: Automated Release Process

## 1. Single tag vs keep chart-* tags

**Decision**: Publish image **and** chart on `vX.Y.Z` only. Delete `.github/workflows/chart-release.yml`. Reject `chart-X.Y.Z` in `scripts/assert-release-tag.sh` (canonical parser). Restrict `scripts/parse-git-tag.sh` to the same `vX.Y.Z` rule or delete it if unused.

**Rationale**: Spec FR-001 / FR-008 — one maintainer action. Current split is the pain being removed. Image job already runs on `v*.*.*`; adding a `chart` job `needs: image` when `push=true` is the smallest change.

**Alternatives considered**:
- Keep `chart-*` as an optional extra — extra ceremony, fails FR-001.
- `workflow_dispatch` instead of tags — spec chose tag push as the trigger.
- Auto-publish on merge — explicitly out of spec.

## 2. Where chart publish lives

**Decision**: Same `ci.yml` workflow. New job `chart` (or `chart-publish`) after `image`, gated with `if: startsWith(github.ref, 'refs/tags/v')` and a strict semver match. PR/branch continues: tests, image **build without push**, helm template matrix (no OCI push).

**Rationale**: Tests already gate tags today (`needs: app` then image). Chart must not publish if image job failed (FR-010). One concurrency group already treats tags as non-cancellable.

**Alternatives considered**:
- Separate `release.yml` on tags only — duplicates checkout/login; 006 already moved away from a merge-time `release.yml`.
- Chart job without `needs: image` — can advertise a chart without a matching image.

## 3. Chart.yaml match (FR-001a)

**Decision**: Script `scripts/assert-release-tag.sh vX.Y.Z` fails unless:
- tag matches `^v[0-9]+\.[0-9]+\.[0-9]+$` (no `-rc`, no `v1.2`)
- `Chart.yaml` `version` == `X.Y.Z`
- `Chart.yaml` `appVersion` == `X.Y.Z` (strip optional quotes)

Run on tag publish **before** image push and again before `helm package` (fail-fast).

**Rationale**: Spec requires both fields equal the tag. Today `assert-chart-tag-version.sh` only checks `chart-*` vs `version`.

**Alternatives considered**:
- Match `version` only — rejected in clarify.
- Rewrite Chart.yaml in CI at publish time — would hide forgotten bumps; spec wants the committed file to already be correct.

## 4. Default-branch tip (FR-001b)

**Decision**: `scripts/assert-tag-is-default-head.sh` fetches `origin/main` (fallback `origin/master`) and requires `GITHUB_SHA == $(git rev-parse origin/<default>)`.

Skip when `github.run_attempt > 1` (idempotent retry after tip moved).

Checkout for tag jobs: `fetch-depth: 0` (or fetch the default branch ref explicitly).

**Rationale**: Spec: newly pushed tag must be current tip; retries must still run. GitHub re-runs increment `run_attempt` without a new tag push.

**Alternatives considered**:
- Any ancestor of default HEAD — rejected in clarify (stale snapshot).
- Require GitHub Environments / tag protection — useful later, not required if the SHA check holds; repo settings remain operator-owned.

## 5. Chart-path bump on PRs (FR-007a/b/c)

**Decision**: `scripts/assert-chart-yaml-bumped.sh` on `pull_request` (and optionally default-branch push of PRs is enough via PR CI).

If `git diff --name-only <base>...HEAD` includes any path under `charts/tracker/` **other than** `Chart.yaml` / `Chart.lock` / `charts/tracker/charts/**` (vendored deps), then **both** `version` and `appVersion` MUST differ from the same fields on `<base>`.

Pure `Chart.yaml` bumps (release prep, no template/values change) pass without extra files.

App/Renovate PRs that do not touch `charts/tracker/` skip the check.

**Rationale**: Spec: chart **sources** require a same-change Chart.yaml update; app PRs must merge without a bump.

**Alternatives considered**:
- Require bump on any `charts/tracker/**` including Chart.yaml-only — redundant.
- Treat `values.yaml` image pins as app-only — still chart sources; they must bump (Helm).

## 6. Image coordinates in the published chart (FR-005)

**Decision**: At package time (tag only, not committed back):
- Keep today’s `sed` of `image.registry` / `image.repository` to `ghcr.io` / `<owner>/tracker`
- Set `image.tag` to `X.Y.Z` in the packaged `values.yaml`

Runtime already uses `image.tag` or `.Chart.AppVersion` (`_helpers.tpl`). After publish, both are `X.Y.Z`.

**Rationale**: Consuming repo installs chart version N and gets image `X.Y.Z` by default. No digest pin in v1 (tag identity is the spec’s correlatable ID). Overwrite of a *different* image at the same tag is rejected by the image idempotency check (below).

**Alternatives considered**:
- Digest-pin in values — safer against tag move, but spec identity is `X.Y.Z`; digest can be a later hardening.
- Leave `image.tag` empty and rely on appVersion only — works, but explicit tag matches the spec wording.

## 7. Idempotent retry (FR-015 / FR-015a)

**Decision**:

**Image**: Always build on tag. After login:
- If remote `ghcr.io/<owner>/tracker:X.Y.Z` missing → push (`X.Y.Z` and `sha-<short>` as today)
- If remote digest equals local build digest → skip push (success)
- If remote digest differs → **fail** (do not push)
- Concurrent runs for the same `X.Y.Z` use these same skip/fail rules (do not overwrite a different digest)

**Chart**: `helm package` then:
- If `helm pull oci://ghcr.io/<owner>/charts/tracker --version X.Y.Z` succeeds → compare **sha256 of this run’s `.tgz` to the pulled artifact**; if hashes match, skip `helm push`; if they differ, **fail** (do not push)
- If missing → `helm push`
- Never `--force` overwrite
- The same skip / fail / push rules apply when two runs for `X.Y.Z` overlap; neither run may overwrite a different artifact

**Rationale**: Helm OCI and ghcr will not safely overwrite; spec forbids overwriting different content and requires retry without a new version.

**Alternatives considered**:
- Always fail if version exists — breaks retry after image-ok/chart-fail.
- Always overwrite — violates spec and can swap production image under a version the consumer already pulled.

## 8. Tests that do not hit ghcr

**Decision**:
- Vitest reads `ci.yml` / asserts `chart-release.yml` **absent**; tag glob `v*.*.*` only; chart job present with `helm push`; no `branches:` publish path.
- Shell fixtures: temp `Chart.yaml`, fake tags, assert script exit codes.
- Keep live helm template matrix and image smoke on non-tag CI.

**Rationale**: Cannot push private packages from PR forks reliably; 006 already uses YAML/policy tests for release shape.

## 9. Docs and 006 contract drift

**Decision**: New contract `specs/017-automated-release-process/contracts/oci-artifacts.md`. Update `specs/006-helm-k8s-deploy/contracts/oci-artifacts.md` to point at 017 as the live release contract (short notice + table). Update `README.md`, `charts/tracker/README.md`, `NOTES.txt`.

**Rationale**: Operators and tests still read 006 contracts; leaving dual-tag text would fail SC-001.

## 10. Unused scripts

**Decision**: Replace `assert-chart-tag-version.sh` usage; delete it. `assert-release-tag.sh` is the only tag parser CI calls. Restrict `parse-git-tag.sh` to `vX.Y.Z` (`kind=app`) or delete it if nothing remains that invokes it.

**Rationale**: Dead `chart-*` paths invite mistaken tags; a second unused parser must not diverge from the gate.

## 11. Publish rights (SR-001 / SC-006)

**Decision**: In-repo: Vitest on `ci.yml` asserts image `push` and `helm push` never run for `pull_request` (only `refs/tags/vX.Y.Z`). Out-of-repo settings: document a GitHub ruleset that restricts creating `v*` tags to maintainers (quickstart). SC-006 is those two checks, not a live “untrusted user” publish attempt.

**Rationale**: Fork PRs must not publish; tag push is already the trusted trigger if only maintainers can create tags.

## 12. Chart defaults must not ship secrets (SR-005)

**Decision**: Vitest on committed `charts/tracker/values.yaml` (and packaged values after `sed` in the chart job) asserts no real DB passwords, OIDC client secrets, or dockerconfigjson payloads — placeholders and empty strings only.

**Rationale**: Publish must not bake cluster credentials into the OCI chart.
