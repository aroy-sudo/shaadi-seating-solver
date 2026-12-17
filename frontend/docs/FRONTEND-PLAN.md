# Frontend Architecture & Product Plan (Finalized)

Locked specification for **Role 3: Frontend & Demo Lead** (`frontend/` on `feat/frontend`) for the WeMakeDevs AWS Winter Hackathon. All work stays strictly inside `/frontend/`, running on Mock Mode (`NEXT_PUBLIC_USE_MOCK=true`) until the backend lanes deploy, with 1-env-var switchover to Live AWS.

---

## 1. System & AWS Integration

- **Dual-Mode API Layer ([`apiClient.ts`](../src/lib/apiClient.ts))**:
  - **Mock Mode (`NEXT_PUBLIC_USE_MOCK=true`)**: Backed by [`mockSolver.ts`](../src/lib/mockSolver.ts) and frozen `/contracts/` 400-guest fixtures (`sample-event-400.json`, `sample-job-result.json`). Persisted across route navigation and browser refreshes in `sessionStorage` (ADR-0002).
  - **Live AWS Mode (`NEXT_PUBLIC_USE_MOCK=false` + `NEXT_PUBLIC_API_URL`)**: Connects to Amazon API Gateway HTTP API, triggers AWS Step Functions (`202 Accepted`), and polls `GET /events/{eventId}/jobs/{jobId}` every `1.5s` backed by DynamoDB (`ShaadiEvents`, `SeatingJobs`).
  - **Cold DynamoDB Auto-Seed**: If `GET /events/{eventId}` returns `404 EVENT_NOT_FOUND` on boot, automatically calls `POST /events/seed-demo` once (ADR-0003).
- **Amplify Hosting**: `frontend/amplify.yml` configured for Next.js App Router (`WEB_COMPUTE`) with `appRoot: frontend`.
- **Required `mockSolver.ts` Fixes**:
  - Always re-solve in `mockTriggerSolve` when existing parties were patched, pinned, or given new feuds (do not skip just because `parties.length === 105`).
  - Transition `finalJob.status` to `"FAILED"` with an actionable `errorMessage` when a patch leaves `hardViolations > 0`.

---

## 2. Responsive Multi-Page App Structure

- **Tech Stack**: Next.js 16 App Router, React 19, TypeScript 5.7, Tailwind CSS v4, `lucide-react`, `next/font/google` (`Plus Jakarta Sans` + `JetBrains Mono`), pure SVG graphics/charts.
- **Responsive Design (Mobile, Tablet, Desktop)**:
  - Collapsible/scrollable mobile navigation and responsive KPI strip (2-column grid on mobile, 5-column bar on desktop).
  - Interactive `1200×800` SVG floorplan scales cleanly on touch/desktop with zoom/pan controls; Inspector & Chaos Studio sits side-by-side on large desktop (`xl:`) and stacks cleanly below on mobile/tablet.
  - Responsive tables and filter controls on `/guests`, `/simulator`, and `/strategies`.
- **Persistent Shell ([`AppShell.tsx`](../src/components/AppShell.tsx))**:
  - Slim unified emerald top header (`48px`) with 4 primary routes (**Seating Plan**, **Late Surprises**, **Priorities**, **Guest List**), Data Mode badge (`Mock` / `AWS` + duration), **Guide** popover (4-step judge walkthrough), and **Reset** button, keeping the desktop floorplan wide and unobstructed (with fixed bottom nav on mobile/tablet).
- **Primary Dashboard (`/`) Visuals**:
  - Inline strategy priority pills (`Balanced Harmony`, `Warmth First`, `Family Cohesion`), spotlight search (`/`), CSV export, Print Table Cards, and Surprise Test trigger above a single-line 5-rule constraint status bar (`All Rules Safe`, `Elders Warm`, `Wheelchairs`, `Feuds`, `open chairs`).

### 4 Dedicated Routes

1. **`/` — Banquet Hall Command Center**
   - Interactive `1200×800` SVG floorplan (`Mandap & Stage`, 4 patio heaters `H1`–`H4`, 2 entrance cold draught zones `DZ1`–`DZ2`, 45 round tables `T01`–`T45` with perimeter seat pips, wheelchair/pin badges, and move-diff pulse rings).
   - 4 toggleable visual lenses: Thermal Zones, Family Groups, Accessibility & Pinned, Feuds & Move Diff.
   - Instant candidate strategy pill switcher (`BALANCED`, `WARMTH_FIRST`, `FAMILY_FIRST`, or `FAST_LOCAL_PATCH` / `FULL_MIN_DISRUPTION`).
   - Click-to-inspect Table/Party Inspector Drawer (`/?table=` deep-linked) with "Why this table?" breakdown and pre-validated **Pin/Unpin Party to Table** via `rsvp-patch` (ADR-0003).
   - Client-side **Export Seating Plan (CSV)** (`seatingExport.ts`) and printable coordinator table cards (`PrintableTableCards.tsx`).
   - Handles `activeJob === null` (45 empty tables + **"400 Unseated Guests — Run Initial Solve"** CTA) and `status === "FAILED"` recovery banner.
2. **`/simulator` — Chaos Simulator (Split View)**
   - Live SVG floorplan locked in Move-Diff lens beside the Late-RSVP controls (stacked vertically on mobile/tablet, side-by-side on desktop).
   - 3 one-click disaster presets (*Chacha's +4 Late Guests + Uncle Feud*, *Sudden Wheelchair Need*, *Multi-Family Overflow Escalation*) + custom patch builder (`addedParties`, `updatedParties`, `newConflicts`).
   - Displays Step Functions escalation status (`FAST_LOCAL_PATCH` vs. `FULL_MIN_DISRUPTION`), interactive `ChangeDiff` move list (`From -> To` + reason), and **"Disruption Saved vs. Full Re-solve"** metric comparing patch moves against `BALANCED`.
3. **`/strategies` — Strategy Lab & AWS Pipeline**
   - Side-by-side comparison cards for `WARMTH_FIRST`, `FAMILY_FIRST`, `BALANCED` + interactive `customWeights` sliders (`Warmth`, `Family`, `VIP`) triggering `POST /events/{eventId}/solve`.
   - Live floorplan preview reflecting strategy selection.
   - Visual AWS Step Functions pipeline (`API Gateway → Step Functions Claim-Check → Validate Lambda → OR-Tools Solve Lambdas → Evaluate & DynamoDB`) with real `timingsMs` and `explanations[]`.
4. **`/guests` — Party & Constraint Directory**
   - Searchable, filterable roster of all 105+ `Parties` (filters: `All`, `Wheelchairs`, `Elders`, `VIP`, `Feuds`, `Pinned`, `Draught Warning`, plus `group` dropdown and text search).
   - Displays `Guests`, `Wheelchair Buffers`, `Seat Cost`, `Feuds`, assigned `Table` & `Thermal Zone`, with 1-click **"Locate on Floorplan"** jump to `/?table=...`.

---

## 3. Domain Docs & Verification

- Domain Glossary: [`frontend/GLOSSARY.md`](../GLOSSARY.md)
- ADRs: `frontend/docs/adr/0001`–`0003`
- Mandatory verification before finishing implementation:
  - `cd frontend && npm test && npm run lint && npm run build` (26 Vitest unit/seam specs across `apiClient.test.ts`, `seatingUtils.test.ts`, `chaosPresets.test.ts`, and `floorplanTypes.test.ts` + TypeScript `tsc --noEmit` + Next.js production build)
  - `python3 contracts/validate_contracts.py` (read-only contract verification)
