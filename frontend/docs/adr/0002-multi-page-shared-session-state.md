# Multi-Page App Router With Shared Context and Mock Session Persistence

We are building a multi-page Next.js App Router UI rather than a single-screen SPA, while `frontend/src/lib/mockSolver.ts` stores its mutable mock state (`ShaadiEvent` and `SeatingJob` map) in a module-level singleton. To prevent route navigation or browser reloads from resetting simulated late-RSVP patches or selected candidate strategies, we wrap all routes in a root `ShaadiProvider` React Context inside `src/app/layout.tsx` and persist the mock store to `sessionStorage` when `NEXT_PUBLIC_USE_MOCK=true` (while Live AWS Mode continues to treat DynamoDB via `GET /events/{eventId}` as the single source of truth).

## Considered Options

- **Single-page SPA (`/`) with tabs**: Simpler state sharing, rejected in favor of dedicated multi-page routes for clarity during the hackathon demo.
- **In-memory module store only**: Rejected because hard-reloading a secondary route (e.g., `/simulator`) in Mock Mode would silently wipe simulated late RSVPs and job history.

## Consequences

- `ShaadiProvider` fetches initial event state once at app mount and shares polling state (`1.5s` interval) across all pages.
- Clicking **Reset / Seed Demo** must clear both the in-memory/API state and `sessionStorage` mock snapshot cleanly.
