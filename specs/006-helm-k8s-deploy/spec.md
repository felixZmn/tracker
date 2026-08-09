# Feature Specification: Helm Kubernetes Deploy & Automated Releases

**Feature Branch**: `006-helm-k8s-deploy`

**Created**: 2026-08-09

**Status**: Draft

**Input**: User description: "this is about maintenance — deploy the application as a Helm chart to my k8s cluster. ingress and gateway api should be supported. an integrated database container is ok, but it must be possible to disable it. updates of dependencies of the software must also be automated so that: renovate runs once a week; merges minor and bugfix updates automatically; new container images are built & pushed; new chart version is released & pushed. out of scope: renovate of consumer k8s cluster can pick this up & auto update. images and chart should be pushed to ghcr.io"

## Clarifications

### Session 2026-08-09

- Q: Default HTTP exposure on install? → A: Neither Ingress nor Gateway API enabled by default (ClusterIP only until operator enables one)
- Q: Bundled database data durability? → A: Durable by default (persistent volume; data survives pod restarts)
- Q: ghcr.io package visibility? → A: Private (authenticated pull required for images and charts)
- Q: When to publish a new chart version? → A: Every successful merge to the default branch that affects app/chart/build (including Renovate auto-merges)
- Q: Renovate update scope? → A: App libraries + base images + CI workflow deps + Helm/chart dependencies (minor/patch auto-merge; majors still manual)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Install the app on Kubernetes via Helm (Priority: P1)

As a cluster operator, I want to install Tracker with a published Helm chart so that the application runs on my Kubernetes cluster with a supported HTTP entry path (Ingress or Gateway API) and a working data store.

**Why this priority**: Without a installable chart and traffic entry support, the maintenance packaging goal is not met.

**Independent Test**: Install the chart with defaults (ClusterIP, integrated DB), confirm no Ingress/Gateway resources; then enable either Ingress or Gateway API and confirm the app is reachable and can persist data.

**Acceptance Scenarios**:

1. **Given** a Kubernetes cluster and authenticated access to the private chart on ghcr.io, **When** the operator installs the chart with default settings, **Then** the application and integrated database start, no Ingress or Gateway API resources are created, and the app is reachable in-cluster via ClusterIP (e.g. port-forward or in-cluster clients).
2. **Given** the chart values, **When** the operator enables Ingress-based exposure, **Then** HTTP(S) traffic reaches the application via Ingress resources.
3. **Given** the chart values, **When** the operator enables Gateway API-based exposure, **Then** HTTP(S) traffic reaches the application via Gateway API resources.
4. **Given** a successful install, **When** the operator upgrades to a newer chart version from ghcr.io, **Then** the release upgrades cleanly without requiring a full reinstall.

---

### User Story 2 - Use an external database instead of the bundled one (Priority: P1)

As a cluster operator, I want to disable the integrated database container and point the application at my own database so that production deployments can use managed or shared database services.

**Why this priority**: Disabling the bundled database is an explicit must-have; install flexibility is required for real cluster use.

**Independent Test**: Install or upgrade with the integrated database disabled and external connection settings provided; confirm the app runs without creating the bundled database workload.

**Acceptance Scenarios**:

1. **Given** chart values that disable the integrated database and supply external database connection details, **When** the operator installs or upgrades, **Then** no bundled database workload is created and the application connects to the external database.
2. **Given** the integrated database is disabled and required external connection details are missing or invalid, **When** the operator installs or upgrades, **Then** the install fails with a clear configuration error before leaving the app in a broken running state.
3. **Given** the integrated database is enabled, **When** the operator installs, **Then** a bundled database workload is created with durable storage and used by the application without requiring an external database.
4. **Given** the integrated database is enabled and data has been written, **When** the database pod restarts or is rescheduled, **Then** previously written application data remains available.

---

### User Story 3 - Automated dependency updates and artifact publishing (Priority: P2)

As a maintainer, I want dependency updates to run on a weekly cadence with automatic merge of minor and bugfix updates, followed by building and publishing new container images and a new chart version to ghcr.io, so that releases stay current without manual busywork.

**Why this priority**: Automation is core maintenance value, but the chart itself (P1) must exist first so releases have something to publish.

**Independent Test**: Simulate or observe a weekly Renovate run that opens/merges eligible minor/patch updates, then verify the pipeline builds and pushes images and a bumped chart version to ghcr.io.

**Acceptance Scenarios**:

1. **Given** the repository’s dependency update automation, **When** the weekly schedule fires, **Then** available updates are proposed for application libraries, container base images, CI workflow dependencies, and Helm/chart dependencies according to configured rules.
2. **Given** an eligible minor or bugfix dependency update in any of those categories, **When** checks pass, **Then** the update is merged automatically without maintainer intervention.
3. **Given** merged changes on the default branch that affect the runnable application, chart, or container build inputs (including Renovate auto-merges), **When** the release workflow runs successfully, **Then** new container image(s) are built and pushed to private ghcr.io and a new chart version is released and pushed to private ghcr.io.
4. **Given** a major dependency update, **When** Renovate proposes it, **Then** it is not auto-merged (maintainer review required).

---

### Edge Cases

- What happens when both Ingress and Gateway API exposure are enabled at once? The chart MUST reject dual enablement so operators do not get conflicting entry resources (at most one exposure mode; ClusterIP-only when neither is enabled).
- What happens when neither Ingress nor Gateway API is enabled (defaults)? ClusterIP-only access MUST work; that is a supported mode, not an error.
- What happens when the integrated database is disabled but connection secrets are incomplete? Install/upgrade MUST fail with an actionable error.
- What happens when image or chart publish to ghcr.io fails after a successful build? The workflow MUST fail visibly; no silent “success” without published artifacts.
- What happens when Renovate opens updates that fail CI? Auto-merge MUST NOT proceed; the PR remains open for maintainer attention.
- What happens on chart upgrade when switching from bundled database to external (or the reverse)? Behavior MUST be documented (data is not automatically migrated by this feature).
- What happens if the cluster cannot provision persistent storage for the bundled database? Install MUST fail with a clear error rather than silently running without durability.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The project MUST provide a Helm chart that deploys the Tracker application to a Kubernetes cluster.
- **FR-002**: Operators MUST be able to expose the application using Kubernetes Ingress.
- **FR-003**: Operators MUST be able to expose the application using Kubernetes Gateway API.
- **FR-004**: Operators MUST enable **at most one** of Ingress or Gateway API per release (ClusterIP-only when both are disabled is valid); enabling both at once MUST be prevented or rejected with a clear error.
- **FR-004a**: Default chart values MUST leave both Ingress and Gateway API disabled; the application MUST be exposed in-cluster via ClusterIP until the operator explicitly enables Ingress or Gateway API.
- **FR-005**: The chart MUST offer an optional integrated database container suitable for simple deployments, with durable storage by default so data survives pod restarts and rescheduling.
- **FR-006**: Operators MUST be able to fully disable the integrated database so no bundled database workload is deployed.
- **FR-007**: When the integrated database is disabled, operators MUST be able to configure the application to use an external database.
- **FR-008**: Application container images MUST be published to ghcr.io as private packages (authenticated pull required).
- **FR-009**: Helm chart packages MUST be published to ghcr.io as private packages (authenticated pull required).
- **FR-010**: Dependency update automation (Renovate) MUST run on a weekly schedule and MUST cover application libraries, container base images, CI workflow dependencies, and Helm/chart dependencies.
- **FR-011**: Renovate MUST automatically merge minor and bugfix (patch) dependency updates in those categories when required checks pass.
- **FR-012**: On every successful merge to the default branch that affects the application, chart, or container build inputs (including Renovate auto-merges), the system MUST build and push new container image(s) to private ghcr.io and release and push a new chart version to private ghcr.io.
- **FR-012a**: Merges that do not affect the application, chart, or container build inputs MUST NOT be required to publish a new chart version.
- **FR-013**: Major dependency updates MUST NOT be auto-merged.
- **FR-014**: Chart values and documentation MUST describe how to enable/disable the bundled database, configure external database connection, and select Ingress vs Gateway API exposure.
- **FR-015**: Sensitive connection details (database credentials, registry credentials used by automation) MUST be injectable via Kubernetes secrets / CI secrets and MUST NOT be required to be stored in plaintext in chart defaults committed as real secrets.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Database credentials and other deployment secrets MUST be supplied via secret references (or equivalent secret injection), not hardcoded in published chart values as real credentials.
- **SR-002**: Published images and chart artifacts on ghcr.io MUST be private packages produced only by trusted CI/release automation (not ad-hoc unauthenticated publishes from local developer machines as the primary path).
- **SR-002a**: Operators and automation MUST authenticate to pull images and charts from ghcr.io; anonymous public pull MUST NOT be relied upon.
- **SR-003**: Deployment configuration MUST NOT weaken application authentication: the deployed app MUST continue to require authenticated access for expense data as in the product’s existing security model.
- **SR-004**: CI logs and chart notes MUST NOT echo secret values (database passwords, tokens, registry credentials).

### Key Entities *(include if feature involves data)*

- **Helm Release**: A named installation of the Tracker chart on a cluster, with values controlling database mode and HTTP exposure.
- **Application Image**: Versioned container image of Tracker published privately to ghcr.io.
- **Chart Package**: Versioned Helm chart artifact published privately to ghcr.io, referencing compatible application image tag(s).
- **Integrated Database Workload**: Optional in-cluster database instance created by the chart when enabled, backed by durable persistent storage by default.
- **External Database Connection**: Operator-provided connection settings used when the integrated database is disabled.
- **Dependency Update Proposal**: Automated weekly change proposals for application libraries, container base images, CI workflow dependencies, and Helm/chart dependencies, with auto-merge rules for minor/patch only.
- **Release Artifacts**: The set of image(s) and chart version published together (or in a defined sequence) after updates land.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A cluster operator with registry credentials can install Tracker from the private published chart on ghcr.io with defaults (ClusterIP only) in under 15 minutes, then enable Ingress and reach the app externally in under 30 minutes total using only chart values/documentation (no manual inventing of manifests).
- **SC-002**: The same path works when enabling Gateway API instead of Ingress, with no chart forks required.
- **SC-003**: With integrated database disabled and valid external database settings, install completes with zero bundled database pods/workloads created.
- **SC-003a**: With integrated database enabled, written data remains available after a database pod restart in acceptance tests (100% of sampled restart checks).
- **SC-004**: Weekly Renovate runs occur on schedule; at least one simulated or real minor/patch update is auto-merged when CI is green.
- **SC-005**: After an auto-merged dependency update (or other default-branch merge affecting app/chart/build) that completes successfully, new private image(s) and a new private chart version appear on ghcr.io within the normal CI/release window (target: under 1 hour from merge when runners are available).
- **SC-006**: 100% of sampled chart installs in acceptance tests keep expense API access behind authentication (no anonymous ledger access introduced by packaging).
- **SC-007**: Major dependency update PRs remain unmerged by automation in acceptance checks.

## Assumptions

- “Maintenance” means packaging, deployability, and release automation for Tracker—not new end-user expense features.
- Default chart install enables the integrated database with durable persistent storage for the simplest path; production operators are expected to disable it when they have an external database.
- Ingress vs Gateway API are alternative exposure modes, both off by default (ClusterIP-only until explicitly enabled); TLS/certificate controller details are environment-specific and configured via values rather than hardcoding one cluster’s issuer.
- Renovate auto-merge applies only to minor and patch/bugfix updates across app libraries, base images, CI workflow deps, and Helm/chart dependencies; major updates require human review.
- Consumer-cluster Renovate (or similar) that watches ghcr.io and auto-upgrades the installed release is explicitly out of scope.
- Existing application auth and money-handling behavior are unchanged by this feature; packaging must not bypass them.
- ghcr.io is the sole required publish target for images and charts for this feature; packages MUST be private (authenticated pull).
- Chart and image versioning follow semantic versioning; a successful default-branch merge that affects app/chart/build publishes both updated image(s) and a new chart version. Exact bump rules (major/minor/patch allocation) will be defined during planning without changing these outcomes.
- Database engine for the bundled option matches whatever the application already requires; this feature does not introduce a new application datastore technology.
