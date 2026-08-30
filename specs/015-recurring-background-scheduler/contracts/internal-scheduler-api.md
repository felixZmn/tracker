# Contract: Internal recurring scheduler API

System-only endpoint invoked by the Kubernetes CronJob (or operator `curl` in non-production). **Not** part of the user-facing OpenAPI surface.

## `POST /api/internal/recurring/run-all`

**Purpose**: Run global recurring generation for all active definitions (FR-003).

### Authentication

| Header | Value |
|--------|--------|
| `Authorization` | `Bearer <SCHEDULER_SECRET>` |

- `SCHEDULER_SECRET` MUST be set in the app Deployment environment (from Helm secret or `app.existingSecret` key).
- Requests without a valid bearer token MUST return **401** with no body leakage of the expected secret.
- End-user session cookies MUST NOT authorize this route.

### Request

- No body required.
- Idempotent: safe to call repeatedly.

### Response `200`

```json
{
  "createdCount": 0,
  "skippedCount": 0,
  "warningCount": 0
}
```

| Field | Type | Description |
|-------|------|-------------|
| `createdCount` | integer ≥ 0 | New occurrence+transaction pairs created |
| `skippedCount` | integer ≥ 0 | Eligible evaluations that did not create (already exists, FR-025, not due, outside lookback, etc.) |
| `warningCount` | integer ≥ 0 | Definitions with `generationWarning` set or updated this run |

### Error responses

| Status | When |
|--------|------|
| 401 | Missing or invalid bearer token |
| 503 | `SCHEDULER_SECRET` unset in environment (fail closed in production) |
| 500 | Unhandled server error (CronJob SHOULD fail/retry) |

### Removed endpoint

`POST /api/v1/recurring/run-due` — **deleted**. User session MUST NOT trigger generation (FR-007, FR-008, SR-001).

## Public API delta: `RecurringDefinition` JSON

Add optional field to serialized recurring definitions (GET list, GET one, POST, PATCH):

```json
{
  "generationWarning": "Linked account is archived. Restore the account or choose another."
}
```

- Omitted or `null` when no warning.
- Visible in recurring settings UI (FR-011, SC-007).
