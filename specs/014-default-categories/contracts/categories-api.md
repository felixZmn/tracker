# Contract: Categories API

Base path: `/api/v1/categories`. All routes require an authenticated session (`requireUser`). Errors use the existing `{ error: { code, message } }` shape.

## Category resource

```json
{
  "id": "string",
  "name": "string",
  "kind": "income" | "expense",
  "helpText": "string | null"
}
```

`helpText` is null or omitted-as-null when empty. Clients MUST tolerate null. GET lists only **active** categories (`archivedAt` null).

## `GET /api/v1/categories`

**Behavior**:
1. Ensure starter categories for the signed-in user ([data-model.md](../data-model.md)).
2. Return active (non-archived) personal categories ordered as today (kind, then name).

**Response** `200`:

```json
{ "items": [ /* Category */ ] }
```

**Authz**: Only the caller’s categories. After first successful GET for a never-provisioned user with zero category rows, `items.length` is 18 with the starter names from FR-003.

## `POST /api/v1/categories`

**Body**:

```json
{
  "name": "string",
  "kind": "income" | "expense",
  "helpText": "string | null"
}
```

`helpText` is optional.

**Response** `201`: Category  
**Errors**: `400` validation/sanitize; `401` unauthenticated; `409` if an **active** category with the same name+kind already exists for the user.

Does not clear `defaultCategoriesProvisionedAt`.

## `PATCH /api/v1/categories/{categoryId}`

**Body** (all fields optional; at least one required):

```json
{
  "name": "string",
  "helpText": "string | null",
  "archived": true
}
```

- Setting `helpText` to `null` or `""` clears help text.
- `"archived": true` soft-archives (`archivedAt = now()`). Un-archive / `"archived": false` is out of scope for v1 unless trivially supported; v1 requires archive-only.
- Rename must not collide with another **active** name+kind for the same user.

**Response** `200`: Category (archived categories MAY be returned on the PATCH response even though they leave subsequent GET lists)

**Errors**: `400` validation; `401` unauthenticated; `404` if not owned / missing; `409` on active name+kind conflict.

## Non-goals

- No public `POST .../seed` or admin re-provision endpoint in v1.
- No hard DELETE of category rows in v1.
- Household co-member category listing may reuse `serializeCategory` (includes `helpText`) without running ensure for the other user.
