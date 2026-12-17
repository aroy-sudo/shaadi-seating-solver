# Shaadi Seating Solver — Frozen REST API Specification

Base URL: `https://<api-id>.execute-api.<region>.amazonaws.com` (API Gateway HTTP API, JSON over HTTPS, CORS enabled for Amplify & `http://localhost:3000`).

All identifiers use **camelCase** (`eventId`, `jobId`, `tableId`, `partyId`). All timestamps are ISO 8601 UTC strings.

---

## Standard Error Shape

All `4xx` and `5xx` responses return `Content-Type: application/json` with this exact body:

```json
{
  "error": "Human-readable error summary",
  "code": "MACHINE_READABLE_ERROR_CODE",
  "details": {}
}
```

| HTTP Status | Typical `code` Values | Description |
| :--- | :--- | :--- |
| `400 Bad Request` | `INVALID_REQUEST`, `VALIDATION_ERROR` | Malformed JSON, missing required fields, or invalid constraint payload |
| `404 Not Found` | `EVENT_NOT_FOUND`, `JOB_NOT_FOUND`, `BASE_JOB_NOT_FOUND` | Referenced `eventId` or `jobId` does not exist in DynamoDB |
| `409 Conflict` | `INVALID_JOB_STATE` | `baseJobId` is not in `SUCCEEDED` state for `rsvp-patch` |
| `500 Internal Server Error` | `INTERNAL_ERROR`, `STEP_FUNCTIONS_ERROR` | Unexpected backend or orchestration failure |

---

## Endpoints

### 1. `POST /events/seed-demo`

Creates or resets the canonical 400-guest demo event (`winter-wedding-demo-400`) in DynamoDB (`ShaadiEvents`) using the frozen layout/party fixture and clears any stale `activeJobId`.

- **Request Body:** None (empty body or `{}`).
- **Response:** `201 Created`
- **Response Body:** Full `ShaadiEvent` object (see [`types.ts`](types.ts)).

```json
{
  "eventId": "winter-wedding-demo-400",
  "name": "Rohan & Meera's Winter Wedding",
  "venue": { ... },
  "tables": [ ... ],
  "parties": [ ... ],
  "activeJobId": null,
  "updatedAt": "2026-12-17T12:00:00Z"
}
```

- **Errors:** `500 INTERNAL_ERROR`

---

### 2. `GET /events/{eventId}`

Fetches the current event state alongside its active seating job (if `event.activeJobId` is non-null).

- **Path Parameters:**
  - `eventId` (`string`, required) — e.g. `winter-wedding-demo-400`
- **Response:** `200 OK`
- **Response Body:**

```json
{
  "event": { ...ShaadiEvent },
  "activeJob": { ...SeatingJob } // or null if no active job
}
```

- **Errors:** `404 EVENT_NOT_FOUND`, `500 INTERNAL_ERROR`

---

### 3. `POST /events/{eventId}/solve`

Creates a new `SeatingJob` in DynamoDB (`status: "RUNNING"`, `mode: "INITIAL"`), updates `ShaadiEvent.activeJobId`, and starts the AWS Step Functions multi-strategy solver workflow using lightweight claim-check input.

- **Path Parameters:**
  - `eventId` (`string`, required)
- **Request Body (optional JSON):**

```json
{
  "mode": "INITIAL",
  "customWeights": {
    "warmth": 0.4,
    "family": 0.4,
    "vip": 0.2
  }
}
```

  - `mode` (optional, default `"INITIAL"`): `"INITIAL"`
  - `customWeights` (optional): `{ warmth: number, family: number, vip: number }`

- **Response:** `202 Accepted`
- **Response Body:**

```json
{
  "eventId": "winter-wedding-demo-400",
  "jobId": "job-20261217-120500-a1b2c3",
  "status": "RUNNING",
  "executionArn": "arn:aws:states:us-east-1:123456789012:execution:ShaadiSolverSM:job-20261217-120500-a1b2c3"
}
```

- **Errors:** `400 INVALID_REQUEST`, `404 EVENT_NOT_FOUND`, `500 STEP_FUNCTIONS_ERROR`

---

### 4. `POST /events/{eventId}/rsvp-patch`

Applies late RSVP additions, party updates (e.g., headcount/wheelchair changes), and newly discovered feud pairs against a completed baseline job (`baseJobId`), then triggers a Step Functions `LATE_RSVP` minimal-disruption re-solve.

- **Path Parameters:**
  - `eventId` (`string`, required)
- **Request Body:**

```json
{
  "baseJobId": "job-20261217-120500-a1b2c3",
  "addedParties": [
    {
      "partyId": "P105",
      "name": "Chacha's Late Guests",
      "size": 4,
      "elders": 1,
      "wheelchairs": 0,
      "group": "GROOM_EXTENDED",
      "vip": false,
      "mustAvoid": [],
      "pinnedTableId": null
    }
  ],
  "updatedParties": [
    {
      "partyId": "P012",
      "wheelchairs": 1
    }
  ],
  "newConflicts": [
    ["P004", "P105"]
  ]
}
```

  - `baseJobId` (`string`, required): ID of a `SUCCEEDED` `SeatingJob` for this event.
  - `addedParties` (optional `Party[]`): New parties to insert into the event before solving.
  - `updatedParties` (optional `Partial<Party>[]`): Each item must include `partyId` and fields to patch.
  - `newConflicts` (optional `[string, string][]`): Bidirectional `mustAvoid` pairs added symmetrically to both parties.

- **Response:** `202 Accepted`
- **Response Body:**

```json
{
  "eventId": "winter-wedding-demo-400",
  "jobId": "job-20261217-121000-d4e5f6",
  "status": "RUNNING",
  "executionArn": "arn:aws:states:us-east-1:123456789012:execution:ShaadiSolverSM:job-20261217-121000-d4e5f6"
}
```

- **Errors:** `400 VALIDATION_ERROR`, `404 EVENT_NOT_FOUND`, `404 BASE_JOB_NOT_FOUND`, `409 INVALID_JOB_STATE`, `500 STEP_FUNCTIONS_ERROR`

---

### 5. `GET /events/{eventId}/jobs/{jobId}`

Retrieves the full `SeatingJob` record from DynamoDB. Polled by the frontend every `1.5s` while `status === "RUNNING"` until `status` transitions to `"SUCCEEDED"` or `"FAILED"`.

- **Path Parameters:**
  - `eventId` (`string`, required)
  - `jobId` (`string`, required)
- **Response:** `200 OK`
- **Response Body:** Full `SeatingJob` object (see [`types.ts`](types.ts)).
- **Errors:** `404 JOB_NOT_FOUND`, `500 INTERNAL_ERROR`
