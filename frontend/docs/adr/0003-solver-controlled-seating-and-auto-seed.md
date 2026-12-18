# Solver-Controlled Seating and Cold-Start Auto-Seed

All seating mutations go strictly through the frozen solver endpoints (`POST /solve` and `POST /rsvp-patch`) rather than freehand drag-and-drop table assignments. On the floorplan inspector, users may only **Pin/Unpin** a **Party** to a pre-validated valid **Table** (disabling targets that violate wheelchair access, capacity, or **Feuds**) and apply the change via `rsvp-patch`. Additionally, if `GET /events/{eventId}` returns `404 EVENT_NOT_FOUND` on initial load in Live AWS Mode, the client automatically invokes `POST /events/seed-demo` once before rendering.

## Considered Options

- **Freehand drag-and-drop between tables**: Rejected because `contracts/api-spec.md` has no direct assignment override endpoint and manual dragging risks producing invalid layouts that bypass CP-SAT guarantees.
- **Manual seed prompt on `404`**: Rejected so judges opening a freshly deployed Amplify URL never hit an empty error state before clicking anything.

## Consequences

- Every displayed layout remains guaranteed feasible (0 hard violations) or explicitly flagged as `FAILED`.
- Client-side pin validation mirrors `canPlaceAtTable()` rules before sending `rsvp-patch`.
- First boot on an empty DynamoDB table performs one automatic `seed-demo` write, leaving `activeJobId: null` so the user still explicitly triggers the first solve.
