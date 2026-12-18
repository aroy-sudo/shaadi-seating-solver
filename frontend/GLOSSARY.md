# Shaadi Seating Solver (Frontend Context)

Domain terms governing the 400-guest winter wedding banquet UI, floorplan visualization, and late-RSVP chaos simulator.

## Language

### Guests & Seating Units

**Party**:
An atomic booking unit of one or more **Guests** that must always be seated together at a single **Table** and is never split.
_Avoid_: Group (reserved for social affiliation such as `GROOM_FAMILY`), Booking, Household

**Guest**:
An individual wedding attendee counted toward a **Party**'s headcount (`size`), distinct from the physical chair/space allocation required at a **Table**.
_Avoid_: Attendee, Seat, Person

**Wheelchair Buffer**:
The extra `+1` space (`wheelchairs`) reserved alongside a wheelchair-using **Guest** to ensure wide-aisle clearance at a wheelchair-accessible **Table**.
_Avoid_: Wheelchair count alone, Extra chair, Accessibility padding

**Seat Cost**:
Total **Table** capacity consumed by a **Party**, computed as `size + wheelchairs` (**Guests** + **Wheelchair Buffers**) and checked against a **Table**'s `capacity`.
_Avoid_: Headcount, Party size, Occupancy (use Occupancy only for a table's summed **Seat Cost**)

### Venue & Constraints

**Table**:
A fixed banquet seating circle (`T01`–`T45`, capacity `10` seats each) positioned in the hall with attributes for `wheelchairAccessible`, `warmthScore`, `nearDraught`, and **Thermal Zone**.
_Avoid_: Seat group, Booth

**Thermal Zone**:
A **Table**'s winter microclimate classification: `WARM_HEATER` (inside a patio heater radius), `NEUTRAL`, or `DRAUGHT` (inside a cold entrance **Draught Zone**).
_Avoid_: Heat map, Temperature tier

**Draught Zone**:
A cold-air region near a banquet hall entrance (`DZ1`, `DZ2`) where elders should not be seated.
_Avoid_: Cold spot, Doorway zone

**Feud**:
A bidirectional `mustAvoid` constraint between two **Parties** forbidding them from sharing the same **Table**.
_Avoid_: Conflict pair, Rival, Block

**Pinned Table**:
A hard assignment (`pinnedTableId`) locking a **Party** (such as VIP parents or grandparents) to one fixed **Table** across all **Strategies** and repairs.
_Avoid_: Locked seat, Reserved table

### Solver & Chaos Operations

**Strategy**:
A named optimization mode produced inside a `SeatingJob` — `WARMTH_FIRST`, `FAMILY_FIRST`, or `BALANCED` for initial solves, and `FAST_LOCAL_PATCH` or **Escalation** (`FULL_MIN_DISRUPTION`) for **Late-RSVP Patches**.
_Avoid_: Algorithm, Mode (reserved for `INITIAL` vs. `LATE_RSVP` job mode)

**Late-RSVP Patch**:
An incremental event mutation (`addedParties`, `updatedParties`, or new **Feuds**) applied on top of a `SUCCEEDED` baseline job via `POST /events/{eventId}/rsvp-patch`.
_Avoid_: Re-solve, Diff, Edit

**Escalation**:
Automatic fallback from `FAST_LOCAL_PATCH` to `FULL_MIN_DISRUPTION` when a **Late-RSVP Patch** either cannot maintain zero hard violations locally or would move more than 4 existing **Parties**.
_Avoid_: Retry, Full reset
