{{/*
Expand the name of the chart.
*/}}
{{- define "tracker.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "tracker.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "tracker.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "tracker.labels" -}}
helm.sh/chart: {{ include "tracker.chart" . }}
{{ include "tracker.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "tracker.selectorLabels" -}}
app.kubernetes.io/name: {{ include "tracker.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Service account name
*/}}
{{- define "tracker.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "tracker.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{/*
Image tag
*/}}
{{- define "tracker.imageTag" -}}
{{- if .Values.image.tag }}
{{- .Values.image.tag }}
{{- else }}
{{- .Chart.AppVersion }}
{{- end }}
{{- end }}

{{/*
Full image reference: [registry/]repository:tag
registry and repository are separate values.
*/}}
{{- define "tracker.image" -}}
{{- $repo := required "image.repository is required" .Values.image.repository -}}
{{- $tag := include "tracker.imageTag" . -}}
{{- if .Values.image.registry -}}
{{- printf "%s/%s:%s" .Values.image.registry $repo $tag -}}
{{- else -}}
{{- printf "%s:%s" $repo $tag -}}
{{- end -}}
{{- end }}

{{/*
PostgreSQL host (bundled)
*/}}
{{- define "tracker.postgresql.host" -}}
{{- printf "%s-postgresql" .Release.Name }}
{{- end }}

{{/*
Fail when both ingress and gateway are enabled
*/}}
{{- define "tracker.validateExposure" -}}
{{- if and .Values.ingress.enabled .Values.gateway.enabled }}
{{- fail "ingress.enabled and gateway.enabled cannot both be true (enable at most one; ClusterIP-only when both are false)" }}
{{- end }}
{{- end }}

{{/*
Fail when external DB required but missing
*/}}
{{- define "tracker.validateDatabase" -}}
{{- if not .Values.postgresql.enabled }}
{{- if not .Values.externalDatabase.existingSecret }}
{{- fail "postgresql.enabled=false requires externalDatabase.existingSecret to be set" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Fail early when the production container would otherwise CrashLoop on missing
OIDC configuration. Secrets stay external; Helm can validate only their name.
*/}}
{{- define "tracker.validateAuth" -}}
{{- if not .Values.app.existingSecret }}
{{- fail "app.existingSecret is required for AUTH_SECRET and AUTH_OIDC_CLIENT_SECRET" }}
{{- end }}
{{- if not (regexMatch "^https://[^/?#]+$" .Values.app.appBaseUrl) }}
{{- fail "app.appBaseUrl must be an HTTPS public origin" }}
{{- end }}
{{- if not .Values.app.oidc.issuer }}
{{- fail "app.oidc.issuer is required for OIDC login" }}
{{- end }}
{{- if not .Values.app.oidc.clientId }}
{{- fail "app.oidc.clientId is required for OIDC login" }}
{{- end }}
{{- end }}

{{/*
Scheduler secret name (generated, inline, or external reference)
*/}}
{{- define "tracker.schedulerSecretName" -}}
{{- if .Values.recurringScheduler.existingSecret }}
{{- .Values.recurringScheduler.existingSecret }}
{{- else if .Values.recurringScheduler.enabled }}
{{- printf "%s-scheduler" (include "tracker.fullname" .) }}
{{- else }}
{{- "" }}
{{- end }}
{{- end }}

{{/*
True when the scheduler needs a secret
*/}}
{{- define "tracker.schedulerSecretConfigured" -}}
{{- if .Values.recurringScheduler.enabled }}
{{- true }}
{{- else }}
{{- false }}
{{- end }}
{{- end }}

{{/*
Kept as a no-op compatibility helper. The scheduler secret is auto-provisioned
when no external or inline secret is configured.
*/}}
{{- define "tracker.validateScheduler" -}}
{{- end }}

{{/*
Pod securityContext for app and scheduler jobs (non-root uid 1001).
*/}}
{{- define "tracker.podSecurityContext" -}}
runAsNonRoot: true
runAsUser: 1001
runAsGroup: 1001
seccompProfile:
  type: RuntimeDefault
{{- end }}

{{/*
Container securityContext: drop capabilities, read-only root.
*/}}
{{- define "tracker.containerSecurityContext" -}}
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities:
  drop:
    - ALL
{{- end }}
