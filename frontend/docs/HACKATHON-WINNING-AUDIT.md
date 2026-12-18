# Shaadi Seating Solver — Hackathon-Winning Audit & Hardening Notes

> **Created:** December 2026 · Branch: `feat/frontend`  
> **Scope:** `/frontend/` alignment with frozen `/contracts/` (`AGENTS.md` §1–§2) for the WeMakeDevs AWS Winter Hackathon brief.

---

## 1. Hackathon Rubric & Problem Statement Alignment

Per the WeMakeDevs AWS Winter Hacks brief (`Shaadi Seating Solver`):
- **Core Scenario:** Seat 400+ winter wedding guests across 45 tables while honoring four simultaneous constraint dimensions: keeping grandparents near patio heaters and away from doorway draughts, reserving `+1 Wheelchair Buffer` space at wide-aisle accessible tables, isolating feuding families across separate tables, and handling last-minute RSVP changes without reshuffling the whole hall.
- **"The Hard Part":** Making competing multi-objective trade-offs legible when everyone competes for the same warm tables (`T01`–`T18`) and proving minimal-disruption repair (`FAST_LOCAL_PATCH` vs `FULL_MIN_DISRUPTION`) when late RSVPs strike.

---

## 2. Primary-Source Findings Implemented

| Area | Finding in Repo Sources | Improvement Implemented |
| :--- | :--- | :--- |
| **Thermal Scarcity Proof** | `contracts/sample-event-400.json` has `57` elder parties (`79` elders, `229` Seat Cost) competing for `180` seats across `18` `WARM_HEATER` tables (a `49`-seat physical deficit); `contracts/sample-job-result.json` puts `1` elder (`P012`) in `DRAUGHT` under `BALANCED`. | Surface live `warmSeatsCapacity / elderSeatCost` ratio + draught-exposed elder indicator (`hasElderInDraught`) directly in `/` ledger & floorplan so judges see scarcity math in seconds. |
| **Access & VIP Clarity** | `FloorplanTableNode.tsx` colored every chair at accessible tables emerald on `ACCESSIBILITY` lens, hiding distinct `+1 Wheelchair Buffer` seats and unpinned VIP parties (`14` VIP parties). | Distinguish regular guests vs bright emerald `+1 Wheelchair Buffer` bays, tint accessible tables, and surface all VIP tables clearly (`hasVip`). |
| **Feud & Move Arrow Readability** | `BanquetFloorplan.tsx` hardcoded only `P005`/`P006` feuds, drew arrows beneath opaque `r=32.5` tables (occluding arrowheads), overlapped opposite swap arcs, and Preset #1 (`P106` at `T31`, `0` existing moves) hid destination feedback on `/`. | Extract `FloorplanOverlayLayer.tsx` + pure `buildMoveArcs` rendered **after** table nodes, trim arrows cleanly to rim radius (`41` svg units), separate swap pairs (`from->to` vs `to->from`), offset multi-feud arcs sharing a table pair, show all separated feud pairs softly in `Feuds & Moves`, render `+NEW` badges on newly added party tables, and list newly added parties in `ChaosPanels.tsx`. |
| **Strategy Base Parity Bug** | `ShaadiProvider.tsx` (`baselinePlan`) and `TableInspector.tsx` (`baselineAssignments`) hardcoded `BALANCED` lookups even when inspecting `WARMTH_FIRST` or `FAMILY_FIRST`, and `chaosPresets.ts` built patches against default `selectedStrategy` rather than `activeJob` canonical base. | Inspect (`activePlan`) strictly against `selectedStrategy`, snapshot & patch against `canonicalStrategy` / `canonicalPlan`, and guard pin editing with a one-click `Switch & Edit Pins` banner when previewing an alternate strategy. |
| **Live AWS `LATE_RSVP` Parity** | Real `solver/` Lambdas (`contracts/types.ts`, `solver/README.md`) only guarantee `FAST_LOCAL_PATCH`/`FULL_MIN_DISRUPTION` candidates on `LATE_RSVP` (not a synthetic counterfactual `BALANCED`), and `ShaadiProvider.tsx` gated `sessionStorage` baseline persistence on `mockMode`. | Persist event-scoped (`eventId`) baseline snapshots across reloads in both Mock and Live AWS modes; make `computeDisruptionComparison` resilient when counterfactual `BALANCED` is omitted; lift selector & persisted `customWeightsDraft`/`customWeightsApplied` into `ShaadiProvider`. |
| **Error & Empty-State Recovery** | `AppShell.tsx` Dismiss button left `lastJob.status === "FAILED"` stuck onscreen; `/simulator` rendered blank below header after `Reset`; `apiClient.ts` didn't forward `AbortSignal` to `fetchJson`; `mockSolver.ts` skipped negative/invalid `newConflicts` `400 VALIDATION_ERROR`. | Add trackable failed-banner dismissal, clear unseated CTAs on `/simulator` and `Chaos Test` tab, signal propagation in `pollJobUntilDone`, and strict `400` validation parity. |
| **3-Minute Demo Flow & Exports** | `HeaderPopovers.tsx` Demo Script promised CSV/Print export on `/guests` and pointed to subroutes that were superseded by `/` inline controls. | Align Demo Script steps with `/` + rail + Chaos Test flow, and add CSV Export & Print Seating Cards directly on `/guests`. |
