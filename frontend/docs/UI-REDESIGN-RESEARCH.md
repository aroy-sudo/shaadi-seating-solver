# Shaadi Seating Solver — Frontend Design & 3-Minute Demo Flow Research

> **Status:** Adopted on `feat/frontend` (December 2026)  
> **Scope:** `/frontend/` only (per `AGENTS.md` §2 strict lane ownership)

---

## 1. Visual Critique of Initial UI (`localhost:3000` Review)

Review of the initial implementation revealed three root usability and visual defects:

1. **Rainbow "Skittle Dots" Overload:** Rendering 10 saturated dots (`#db2777`, `#9333ea`, `#0284c7`, `#0d9488`, `#d97706`, `#4f46e5`, `#e11d48`, `#475569`) around all 45 small wire circles created severe chromatic noise. Judges could not tell guests' comfort, available seats, or constraint priorities without hovering.
2. **Washed-Out Generic Surface:** Flat `#faf7f2` beige background paired with stacked thin-bordered white SaaS boxes lacked hierarchy and felt generic rather than evoking an Indian winter wedding venue planner.
3. **Fragmented Multi-Page Demo Flow:** Splitting floorplan inspection, strategy comparison, and late-RSVP chaos across separate routes slowed down a sub-3-minute live demo and hid cause-and-effect between triggering a late RSVP and watching minimal-disruption repair arrows land on the hall.

---

## 2. Primary Source Research Synthesis

### A. Hospitality Top-View Floorplan Standards (`SevenRooms`, `Resy`, `Prismm / AllSeated`)
- **Sculpted Geometric Banquet Rounds & Radial Seating ([Resy Floor Plan](https://resy.com), [SevenRooms](https://sevenrooms.com), [Prismm](https://www.prismm.com)):**
  - Production banquet floorplans draw each table as a crisp scaled circle containing the centered Table ID and occupancy fraction (`T05`, `10/10`), framed radially by **curved architectural chair shapes** spaced by angular trigonometry ($\theta_i = \frac{2\pi i}{N} - \frac{\pi}{2}$) rather than floating confetti dots.
  - At full-hall zoom, chair shapes must immediately encode **Occupied vs. Open Capacity vs. Wheelchair Accessibility** without text overflow.
- **Chromatic Restraint & Contextual Lenses:**
  - Limit default view encoding to at most **3–4 calm semantic states** (Warm Heater Comfort, Neutral, Cold Draught Hazard, Selected/Moved).
  - Reserve multi-party group colors (`VIP Gold`, `Groom Slate-Navy`, `Bride Burgundy`, `Friends Sage`) for an explicit **Family Sides** lens toggle, paired with crisp shapes/badges (Lock for Pinned VIP, Wheelchair glyph for Step-Free Bay) so color is never the sole cue.

### B. Winter Shaadi Aesthetic Palette
- **Chrome & Navigation:** Deep Peacock Emerald (`#0D2824`) rail and header bar paired with Burnished Champagne Brass (`#D99B26` / `#E3B65B`) highlights and Warm Pearl (`#F6F3EC`) typography—anchoring heritage Indian wedding hospitality while maintaining $\ge 7:1$ dark-surface legibility.
- **Architectural Floorplan Paper:** Crisp Ivory Linen (`#F5F2EB` workspace, `#FFFDF9` drafting board) with dark obsidian slate (`#131A18`) typography, warm amber glow zones around Patio Heaters (`H1–H4`), and frosted sky boundaries (`#EBF5FA`) on bottom Cold Entrance Draught Zones (`DZ1–DZ2`).

---

## 3. Target User Flow (Sub-3-Minute Demo on `/` + Deep-Dive Subroutes)

To ensure first-time judges understand the solver within **15 seconds** and complete a full demo in **under 3 minutes**:

1. **Full Architectural Top-View First:** The entire `1200×800` hall (`Mandap & Ceremonial Stage`, `H1–H4 Heaters`, `45 Tables T01–T45`, and bottom `Doorway Draught Zones`) is framed cleanly above the fold on desktop alongside a docked **2-tab Coordinator Studio (`Table Inspector` · `Chaos Test`)** (including `Wedding Hall Audit Ready` quick-jump summary when no table is selected).
2. **Instant Comprehension on Landing:**
   - Slim **5-metric guarantee bar** shows live solver invariants (`0 Hard Violations`, `Elders Warm %`, `Wheelchairs %`, `Feuds Apart %`, `Seat Cost / 450`).
   - Clicking any table immediately shows seated parties, explicit human-readable *"Why Seated Here"* proof, and pre-validated **Pin / Unpin** switches.
3. **Inline Strategy Switching & Inline Chaos Repair:**
   - **Strategy Profiles (`Balanced Harmony`, `Warmth First`, `Family Cohesion`)** live directly in the Emerald Rail so judges toggle optimization objectives live and watch tables/KPIs adapt instantaneously.
   - **In-Place `Chaos Test` Tab on `/`:** Triggers the 3 flagship Late-RSVP disaster presets directly beside the main floorplan, switching automatically to the **Move Diff Overlay** and proving minimal guest displacement (`Moved X parties instead of Y`) without navigating away from the hall—while `/simulator`, `/strategies`, and `/guests` remain cleanly available for custom builder inputs, custom objective weights, and full-roster filtering.
