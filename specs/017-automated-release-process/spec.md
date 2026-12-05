# Feature Specification: Automated Release Process

**Feature Branch**: `017-automated-release-process`

**Created**: 2026-09-09

**Status**: Superseded by [`021-auto-release-on-main`](../021-auto-release-on-main/)

**Input**: User description: "i want to have some kind of release automation. this should be loosely based on whats currently happening on the repo. in the end, when i develop something, thhere should be an easy mechanism that ensures that an image is build, the image is tagged and pushed to the repo, and a new chart veresion is released, using this newly created image. in the end, i do not care how all of this is done - if there are git tags, git releases, and so on. i want to have an highly automated process that creates a new imge and chart release for me. if there are chart adjustments needed for the new image, they are part of the regular development process, and they will be released together with the next app release. for context: this new chart is then used in another repo to deploy the application to the cluster."

## Clarifications

### Session 2026-09-09

- Q: When chart sources change during development, must chart version metadata be updated? → A: **Yes.** Every change that touches the chart MUST update `Chart.yaml` in that same change. Validation MUST reject chart-source changes that do not update `Chart.yaml`.
- Q: How is a release started? → A: **Pushing version tag `vX.Y.Z`.** That tag push starts the publish pipeline, which builds and publishes the image and publishes the chart. The tag version MUST match `Chart.yaml` (`version` and `appVersion` both `X.Y.Z`). Creating a GitHub Release is only one way to produce that tag; the trigger is the tag push, not a separate “run pipeline” control.
- Q: Must `Chart.yaml` be updated when the application image changes? → A: **Yes, for the version you ship.** If a new image is published, `Chart.yaml` MUST record the new app version. This is not optional at publish time.
- Q: Must every application-changing PR bump `Chart.yaml`? → A: **No.** Bump `Chart.yaml` when chart files change (in that same change), and **before pushing the version tag** so the published image’s app version is recorded. Feature PRs and dependency-update PRs MAY merge without a `Chart.yaml` bump.
- Q: How does retry work if publish failed after the tag exists? → A: **Same tag, idempotent.** Re-run publish for `vX.Y.Z`. Missing artifacts are published. Identical existing artifacts count as success. Do not overwrite with different content. Fail if an existing artifact is not the same release.
- Q: May a version tag on a feature branch publish? → A: **No.** A **newly pushed** version tag MUST point at the **current default-branch tip**. A tag on any other commit MUST fail and MUST NOT publish. Idempotent retries of an already-pushed tag MAY run after the tip has moved (see the tip-check question below).
- Q: Which `Chart.yaml` fields must equal the tag? → A: **Both.** `version` and `appVersion` MUST each equal `X.Y.Z` (the tag without `v`). One identity for tag, image, and chart. A chart-only ship still sets both, so a new image tag is published even if application code did not change.
- Q: Must the tag point at current default-branch tip? → A: **Yes.** A newly pushed version tag MUST point at the current default-branch tip. Idempotent retries of that same tag MUST still run on the original tagged commit even if the default branch has moved on.
- Q: Do chart-only updates require an app release? → A: **Yes.** There is no chart-only production publish. Shipping chart-only work uses the same `vX.Y.Z` path: a new image is built from current application source and a new chart is published that references that image.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - One version tag publishes image and chart together (Priority: P1)

As a maintainer, after development for a release is **on the default branch** (application changes plus any chart adjustments already merged; `Chart.yaml` updated for chart-file changes and **updated to the ship version before I tag**), I **push version tag `vX.Y.Z` at the current default-branch tip**. That single action starts the publish pipeline: it builds the application image, publishes it as version `X.Y.Z`, and publishes a **new chart version `X.Y.Z` that references that same image**. The tag version MUST match `Chart.yaml` (`version` and `appVersion` both `X.Y.Z`). I do not perform a second packaging step, a separate chart-only publish, or hand-edit image coordinates as part of releasing.

**Why this priority**: Today publishing the image and publishing the chart are separate maintainer rituals. The value of this feature is one easy, reliable path that produces both artifacts a consuming deployment can use.

**Independent Test**: From a default-branch commit that includes app and/or chart changes and a matching `Chart.yaml` version, push tag `vX.Y.Z` once; confirm a new image exists in the existing private registry and a new chart version exists that points at that image, with no further maintainer packaging steps.

**Acceptance Scenarios**:

1. **Given** development for a release is complete on the intended source and `Chart.yaml` `version` and `appVersion` are both `X.Y.Z`, **When** the maintainer pushes tag `vX.Y.Z`, **Then** a new application image is built and published to the existing private image registry as version `X.Y.Z`.
2. **Given** that image publish has succeeded as part of the same tagged release, **When** the process continues, **Then** chart version `X.Y.Z` is published to the existing private chart registry and that chart’s default application image is the image from this release (not a previous image).
3. **Given** a successful publish from tag `vX.Y.Z`, **When** the maintainer inspects the outcome, **Then** the tag, the image, and the chart all share identity `X.Y.Z`.
4. **Given** the maintainer has pushed tag `vX.Y.Z`, **When** publishing completes successfully, **Then** no additional tagging, registry login, packaging, or image-reference editing is required of them to make the chart installable by the consuming deployment repository.
5. **Given** a version tag `vX.Y.Z` where `Chart.yaml` `version` and `appVersion` are not **both** `X.Y.Z` on the tagged revision, **When** the publish process runs, **Then** it fails and does not publish a new chart version.
6. **Given** a newly pushed version tag `vX.Y.Z` does **not** point at the current default-branch tip, **When** the publish process runs, **Then** it fails and MUST NOT publish an image or a chart.
7. **Given** tag `vX.Y.Z` was valid at the default-branch tip when first pushed, and the default branch has since moved, **When** publish is retried for that same tag, **Then** retry is still allowed on the original tagged commit.

---

### User Story 2 - Chart and app version work happens in development (Priority: P1)

As a maintainer, I update `Chart.yaml` when I change chart sources (in that same change). Application and dependency updates may land **without** a bump. When I am ready to ship, I set `Chart.yaml` `version` and `appVersion` both to the `X.Y.Z` I will tag, if they are not already, then I push `vX.Y.Z`. I do **not** run a separate chart-only production publish.

**Why this priority**: Chart-file edits stay versioned immediately. App-version metadata is required for the **published** image, not for every merge, so dependency automation and multi-PR features can land before a single tag.

**Independent Test**: Merge an application change without bumping `Chart.yaml`; later update `Chart.yaml` to `X.Y.Z` and push tag `vX.Y.Z`; confirm publish succeeds. Separately, a chart-file change without a `Chart.yaml` update is rejected.

**Acceptance Scenarios**:

1. **Given** chart sources were updated in development **and `Chart.yaml` was updated in that same change**, and those changes are on the source being released but not yet published, **When** tag `vX.Y.Z` matching that `Chart.yaml` is pushed and publish succeeds, **Then** the published chart includes those chart adjustments and the version from that `Chart.yaml`.
2. **Given** a proposed change that modifies chart sources but does **not** update `Chart.yaml`, **When** validation runs, **Then** the change is rejected and cannot proceed as a successful development change.
3. **Given** an application or dependency change that does **not** touch chart sources and does **not** update `Chart.yaml`, **When** validation runs, **Then** the change is **not** rejected for missing a `Chart.yaml` bump.
4. **Given** application changes have merged and `Chart.yaml` still has the previous published version, **When** the maintainer prepares to tag a new release, **Then** they set `Chart.yaml` `version` and `appVersion` both to the new `X.Y.Z` **before** pushing `vX.Y.Z`.
5. **Given** only chart sources changed since the last release (no application behavior change) and `Chart.yaml` was updated, **When** the maintainer pushes a matching version tag at the default-branch tip, **Then** a new image is still published from current application source and a new chart version is published that uses that image. This **is** an app release (new image tag); there is no chart-only production path.

---

### User Story 3 - Consuming deployment can pick up the new chart (Priority: P2)

As the operator of the **separate deployment repository** that installs Tracker onto the cluster, after a successful release from this project I can install or upgrade using the newly published chart version. That chart pulls the matching application image. This feature does not change how that other repository is structured; it only guarantees that each successful release produces a usable chart+image pair.

**Why this priority**: The chart exists to be consumed elsewhere. A release that publishes artifacts the other repo cannot install has failed its purpose. Cluster auto-upgrade in that other repo remains out of scope.

**Independent Test**: After a successful release, using only the new chart version and existing registry authentication, render or install the chart and confirm it requests the image published in that same release.

**Acceptance Scenarios**:

1. **Given** a successful release that published chart version N, **When** the consuming deployment repository (or an equivalent install) uses chart version N with existing registry credentials, **Then** it can resolve the chart and the application image without additional packaging from this project.
2. **Given** chart version N from a successful release, **When** its default image identity is compared to the image published in that release, **Then** they match.
3. **Given** the consuming repository’s existing install/upgrade process, **When** a new chart version is published, **Then** no new install contract is required beyond choosing the new chart version (exposure, database, and secret patterns remain as they already are).

---

### User Story 4 - Failed or incomplete publishes are obvious (Priority: P2)

As a maintainer, if image build, image publish, or chart publish fails, the release does **not** look successful. I can tell what failed and retry without guessing whether the consuming repo would get a chart that points at a missing image.

**Why this priority**: Partial publishes are how a “release” becomes a production incident in the other repository.

**Independent Test**: Simulate or force failure at image publish and at chart publish; confirm the release is reported as failed and that a successful chart is never advertised without its matching image. Retry the same tag: missing artifacts appear; already-published matching artifacts are left as-is and the run can succeed.

**Acceptance Scenarios**:

1. **Given** the image build or image publish fails, **When** the release process finishes, **Then** it is reported as failed and no new chart version is published for that attempt.
2. **Given** the image was published but chart publish fails, **When** the release process finishes, **Then** it is reported as failed (not success), and maintainers are not told a new chart version is available.
3. **Given** a previous attempt failed after tag `vX.Y.Z` already exists, **When** the maintainer retries publish for that **same** tag, **Then** missing image or chart artifacts for `X.Y.Z` are published and a later successful run yields a matching pair without a new version.
4. **Given** image `X.Y.Z` (and/or chart `X.Y.Z`) already exists from this same release, **When** publish is retried for `vX.Y.Z`, **Then** those existing artifacts are treated as success (not overwritten) if they are the same release.
5. **Given** an artifact already exists for `X.Y.Z` that is **not** this release (different content), **When** publish runs for `vX.Y.Z`, **Then** it fails and MUST NOT overwrite.

---

### Edge Cases

- What happens if chart sources change but `Chart.yaml` is not updated in that same change? Validation MUST reject the change; it MUST NOT merge or count as a successful development change.
- What happens if the application or dependencies change but `Chart.yaml` is not updated in that same change? Validation MUST **allow** the change. The maintainer MUST update `Chart.yaml` before pushing a new version tag for that work.
- What happens if version tag `vX.Y.Z` does not match `Chart.yaml` on the tagged revision (`version` and `appVersion` not both `X.Y.Z`)? The process MUST fail visibly and MUST NOT publish a new chart version.
- What happens if version tag `vX.Y.Z` points at a commit that is not on the default branch, or a **newly pushed** tag does not point at the current default-branch tip? The process MUST fail visibly and MUST NOT publish an image or a chart.
- What happens if publish is retried after the default branch has moved past the tagged commit? Retry of that **same** tag MUST still be allowed (FR-015); the tip check applies to newly pushed tags, not to retries.
- What happens if a version identity for the image or chart already exists in the registry **from this same release**? Retry MUST treat it as success (idempotent) and MUST NOT overwrite.
- What happens if a version identity already exists in the registry **from a different release** (different content)? The process MUST fail visibly and MUST NOT overwrite.
- What happens if two version-tag publishes run at the same time? Concurrent runs MUST remain idempotent for the same `X.Y.Z`; they MUST NOT publish mismatched image/chart pairs.
- What happens if required registry credentials are missing or invalid? The release MUST fail before reporting success; logs MUST NOT print secret values.
- What happens if automated checks that already gate ordinary development (tests, image build verification, chart validation) have not passed for the source being released? The release MUST NOT publish production artifacts from that source.
- What happens if the chart sources on the released revision still pin an older image identity? The release process MUST publish a chart that references the **new** image from this release; leftover development-time image pins MUST NOT win.
- What happens if the maintainer only wanted a documentation-only commit released? They MAY still push a version tag; it still publishes a new image from current source and a new chart, and `Chart.yaml` on that revision MUST match the tag. There is no special skip path required for v1.
- What happens if chart publish fails after the image already exists in the registry? The overall attempt is failed (chart is not advertised as available). A retry of the **same** tag MUST publish the missing chart and treat the existing image as success if it is the same release.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Maintainers MUST be able to **push version tag `vX.Y.Z` at the current default-branch tip** and have that single action result in both a published application image and a published chart version, without a second packaging ritual.
- **FR-001a**: On the tagged revision, `Chart.yaml` `version` and `appVersion` MUST **both** equal `X.Y.Z` (the tag without `v`). If either field differs, or the two fields differ from each other, the release MUST fail without publishing a new chart version.
- **FR-001b**: A **newly pushed** version tag MUST point at the current default-branch tip. A newly pushed tag that does not MUST fail and MUST NOT publish production artifacts. Idempotent retries of an already-pushed tag MUST run against that tag’s original commit even if the default branch has moved on.
- **FR-002**: Pushing that version tag MUST start the publish pipeline, which MUST build the application image from the tagged default-branch revision.
- **FR-003**: On success, the process MUST publish that image to the **existing private image registry** as version `X.Y.Z` (not an anonymous floating “latest”-only publish as the primary install identity).
- **FR-004**: On success, the process MUST publish chart version `X.Y.Z` to the **existing private chart registry**.
- **FR-005**: The newly published chart MUST reference the application image published in the **same** release as its default application image.
- **FR-006**: The version tag, image, and chart for one successful release MUST share identity `X.Y.Z`.
- **FR-007**: Chart source changes that are present on the tagged revision MUST be included in the published chart (chart work done in ordinary development ships with that app release).
- **FR-007a**: Every development change that touches chart sources MUST update `Chart.yaml` in that same change (`version` and `appVersion` both set to the intended next `X.Y.Z`).
- **FR-007b**: Validation MUST reject any change that touches chart sources but does not update `Chart.yaml`.
- **FR-007c**: Application and dependency-update changes that do **not** touch chart sources MUST be allowed to merge **without** a `Chart.yaml` bump.
- **FR-007d**: Ship-time Chart.yaml identity is **FR-001a** (do not duplicate that rule). Forgetting to set both fields to `X.Y.Z` before tagging is caught by FR-001a.
- **FR-008**: The primary supported path MUST be this combined app+chart release from one version tag. Shipping chart-only source changes MUST still use that path (new image from current application source + new chart). A separate chart-only production publish (new chart, reuse previous image tag without a new image) MUST NOT be a supported v1 path.
- **FR-009**: The process MUST fail the release (no success status) if image build, image publish, or chart publish fails, except where an artifact is already present from this same release (FR-015a).
- **FR-010**: The process MUST NOT advertise a successful new chart version when the matching image for that release is not available (not published in this run and not already present as this same release).
- **FR-011**: Ordinary development validation (the existing test / image-build / chart-check path used before merge) MUST remain available **without** publishing production images or charts.
- **FR-012**: Publishing MUST continue to target the same private destinations operators already use so the consuming deployment repository can keep installing from those destinations.
- **FR-013**: Each newly published chart version MUST be installable or upgradable by the consuming deployment repository using existing authentication, without extra packaging steps in this project.
- **FR-014**: After ordinary development (including dependency-update merges), the maintainer MUST be able to ship by ensuring `Chart.yaml` is the new `X.Y.Z` (if not already) and pushing **one** version tag `vX.Y.Z`; they MUST NOT need a second publish ceremony or dual version identifiers.
- **FR-015**: Retrying a failed release MUST be possible **on the same version tag** `vX.Y.Z` (no new `Chart.yaml` version required solely to retry).
- **FR-015a**: Retry MUST be idempotent: missing artifacts for `X.Y.Z` are published; identical existing artifacts for this release count as success; existing artifacts that are **not** this release MUST fail the run and MUST NOT be overwritten.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

This feature does not change how the application authenticates users or stores expenses. It does publish the artifacts that run in the cluster, so supply-chain and secret handling apply.

- **SR-001**: Production image and chart publishing MUST be possible only for trusted release automation and authorized maintainers; arbitrary contributors MUST NOT be able to publish production artifacts by opening a change request alone. Change-request events MUST NOT publish. Version-tag creation MUST be limited to people who are allowed to ship (repository tag protection / ruleset).
- **SR-001a**: A newly pushed version tag that does not point at the current default-branch tip MUST NOT publish production artifacts (unmerged or stale snapshots MUST NOT become the installable image/chart).
- **SR-002**: Published images and charts MUST remain **private**; anonymous public pull MUST NOT become the supported install path.
- **SR-003**: Registry credentials, tokens, and other secrets used to publish MUST NOT appear in logs, release notes, chart text, or source control.
- **SR-004**: The published application MUST continue to require authenticated access for expense data; packaging and release automation MUST NOT introduce an unauthenticated production image or weaken the existing security model.
- **SR-005**: Release automation MUST NOT write real cluster database credentials or session secrets into published chart defaults.

### Key Entities *(include if feature involves data)*

- **Release**: The publish started by pushing version tag `vX.Y.Z` (and any later idempotent retries of that same tag). It is successful only when both an application image and a chart version from the tagged revision are available and paired, all as `X.Y.Z` matching `Chart.yaml`.
- **Application Image**: Versioned runnable Tracker application published to the existing private image registry.
- **Chart Package**: Versioned deployment chart published to the existing private chart registry; default image identity points at the Application Image from the same Release. `Chart.yaml` `version` and `appVersion` MUST both equal the ship identity `X.Y.Z`. Both MUST change in the same development change when chart sources change, and both MUST be set to `X.Y.Z` before a new version tag is pushed.
- **Release Identity**: Version `X.Y.Z` from tag `vX.Y.Z`; `Chart.yaml` `version` and `appVersion` both equal `X.Y.Z`; image and chart use the same identity.
- **Consuming Deployment Repository**: Separate repository that installs the published chart onto the cluster; not modified by this feature except that it can select a new chart version when one exists.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A maintainer who has finished development can produce a complete published image **and** matching chart by pushing **one** version tag `vX.Y.Z` on the default branch, with **under 2 minutes of active human effort** (waiting for automation to finish does not count against that budget).
- **SC-001a**: **100%** of sampled successful publishes from tag `vX.Y.Z` publish image and chart as `X.Y.Z` with `Chart.yaml` `version` and `appVersion` both `X.Y.Z` on that revision.
- **SC-001b**: **100%** of sampled **newly pushed** version tags that do not point at the current default-branch tip fail publish and produce **no** new production image or chart. **100%** of sampled retries of an already-pushed tag still run after the default branch has moved.
- **SC-002**: **100%** of releases reported as successful publish a chart whose default application image is the image published in that same release.
- **SC-003**: **0%** of releases reported as successful are missing either the image or the chart.
- **SC-004**: After a successful release, an operator of the consuming deployment repository can install or upgrade using only the new chart version and existing registry access, with **no additional packaging** from this project, in the same way they already install Tracker.
- **SC-005**: Chart source changes present on the tagged revision appear in the published chart in **100%** of sampled successful releases.
- **SC-005a**: **100%** of sampled development changes that touch chart sources either update `Chart.yaml` in the same change or are rejected by validation.
- **SC-005b**: **100%** of sampled application- or dependency-only changes **without** a `Chart.yaml` bump are allowed to merge. **100%** of sampled successful new publishes have `Chart.yaml` matching tag `vX.Y.Z` (app version recorded for that image).
- **SC-006**: In acceptance checks, a person without maintainer/publish rights cannot publish a production image or chart. Change requests MUST NOT publish. Creating version tags MUST be limited to people allowed to ship.
- **SC-007**: In acceptance checks, failed image or chart publish never yields a success status (**100%** of sampled failures are visible as failures), except idempotent retries that complete the same release (SC-007a).
- **SC-007a**: **100%** of sampled retries of tag `vX.Y.Z` after a partial failure either complete the same `X.Y.Z` image+chart pair without overwriting different content, or fail visibly if an existing artifact is not this release.

## Assumptions

- **Release is started by pushing version tag `vX.Y.Z` at the current default-branch tip, not by every merge.** Maintainers push that tag when they want to ship. `Chart.yaml` `version` and `appVersion` MUST both equal `X.Y.Z`. A GitHub Release is optional convenience for creating the tag; it is not a second required trigger. This replaces today’s two-step image-then-chart publish while keeping the same private image and chart destinations.
- Today’s separate image and chart publish rituals (with dual identifiers kept in sync by hand) are the behavior this feature replaces. Destinations stay the same: the existing private image registry and private chart registry already used by operators and the consuming repo.
- Validation on change requests and on the default branch without publishing remains; this feature automates **publish**, not the need for tests.
- One successful release always publishes **both** a new image (built from current application source) and a new chart. Chart-only development still uses the same version-tag path and **is** an app release (new image tag). There is no chart-only production path in v1 (no “new chart, keep previous image tag”).
- Image, chart, and version tag share one identity `X.Y.Z`. `Chart.yaml` `version` and `appVersion` MUST both equal that identity. `Chart.yaml` MUST be updated in the same development change when chart sources change (both fields). Application and dependency PRs need not bump it. Before tagging a new release, the maintainer MUST set both fields to `X.Y.Z`. Exact bump size (major/minor/patch) is a maintainer choice. A chart-only ship still bumps both fields so a new image tag is published.
- The consuming deployment repository and live cluster upgrade process are **out of scope**. This project does not auto-change the other repo or auto-upgrade the cluster. Consumer-side automation that watches for new chart versions remains out of scope (same boundary as the existing packaging work).
- Existing chart install behavior (ClusterIP default, optional Ingress or Gateway API, bundled vs external database, private pulls) is unchanged except that each new chart version points at the image from its release.
- Existing weekly dependency-update automation is unchanged and MUST be able to merge without a `Chart.yaml` bump. When the maintainer later wants those updates in a published image, they bump `Chart.yaml` and push a version tag.
- Application authentication and money math are unchanged.
- “Pushed to the repo” in the request means published to the project’s existing private package destinations (image and chart), not that git history is the artifact store.
