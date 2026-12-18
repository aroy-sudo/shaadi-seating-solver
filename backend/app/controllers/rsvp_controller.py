"""RSVP & Check-In Controller: Idempotent bulk RSVP import and wedding-day QR check-ins."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import (
    Event,
    Guest,
    GuestConstraint,
    GuestParty,
    SeatAssignment,
    SeatingPlan,
    VenueTable,
)
from app.models.live_state import ShadiLiveStateRepository
from app.views.rsvp_views import (
    BulkRSVPRequest,
    BulkRSVPView,
    CheckInRequest,
    CheckInView,
    ConstraintSummaryView,
    EventRosterView,
    GuestPatchRequest,
    GuestView,
    PartySummaryView,
    PinPartyRequest,
)


class RSVPController:
    """Orchestrates idempotent bulk RSVP ingestion, guest listing, and QR check-in."""

    def __init__(self, db: Session, live_state: ShadiLiveStateRepository) -> None:
        self.db = db
        self.live_state = live_state

    def _get_event_or_404(self, event_id: str) -> Event:
        event = self.db.get(Event, event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Event '{event_id}' not found.",
            )
        return event

    def bulk_import_rsvps(
        self,
        event_id: str,
        payload: BulkRSVPRequest,
        idempotency_key: str | None = None,
    ) -> BulkRSVPView:
        """
        Atomically import guest parties, guests, accessibility flags, and social constraints.
        If Idempotency-Key was already processed, returns cached response without duplicating rows.
        """
        self._get_event_or_404(event_id)
        scoped_key = f"RSVP#{event_id}#{idempotency_key}" if idempotency_key else None

        if scoped_key:
            cached = self.live_state.check_idempotency(scoped_key)
            if cached is not None:
                view = BulkRSVPView.model_validate(cached)
                view.idempotent_replay = True
                return view

        tables_by_code = {
            t.table_code: t.table_id
            for t in self.db.scalars(
                select(VenueTable).where(VenueTable.event_id == event_id)
            ).all()
        }

        party_id_map: dict[str, str] = {}
        for p_in in payload.parties:
            party = GuestParty(
                event_id=event_id,
                family_name=p_in.family_name,
                side=p_in.side,
                vip_tier=p_in.vip_tier,
            )
            self.db.add(party)
            self.db.flush()
            party_id_map[p_in.party_key] = party.party_id

        guest_id_map: dict[str, str] = {}
        for g_in in payload.guests:
            party_id = party_id_map.get(g_in.party_key) if g_in.party_key else None
            pinned_id = None
            if g_in.pinned_table_code:
                pinned_id = tables_by_code.get(g_in.pinned_table_code)
                if pinned_id is None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Unknown pinned_table_code '{g_in.pinned_table_code}'.",
                    )
            guest = Guest(
                event_id=event_id,
                party_id=party_id,
                full_name=g_in.full_name,
                rsvp_status=g_in.rsvp_status,
                is_wheelchair=g_in.is_wheelchair,
                is_elderly=g_in.is_elderly,
                needs_highchair=g_in.needs_highchair,
                pinned_table_id=pinned_id,
            )
            self.db.add(guest)
            self.db.flush()
            guest_id_map[g_in.guest_key] = guest.guest_id

        constraints_created = 0
        for c_in in payload.constraints:
            ga_id = guest_id_map.get(c_in.guest_a_key)
            gb_id = guest_id_map.get(c_in.guest_b_key)
            if not ga_id or not gb_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Constraint references unknown guest key: {c_in.guest_a_key} / {c_in.guest_b_key}",
                )
            self.db.add(
                GuestConstraint(
                    event_id=event_id,
                    guest_a_id=ga_id,
                    guest_b_id=gb_id,
                    constraint_type=c_in.constraint_type,
                    weight=c_in.weight,
                )
            )
            constraints_created += 1

        self.db.commit()

        result = BulkRSVPView(
            event_id=event_id,
            parties_created=len(party_id_map),
            guests_created=len(guest_id_map),
            constraints_created=constraints_created,
            guest_id_map=guest_id_map,
            party_id_map=party_id_map,
            idempotent_replay=False,
        )
        if scoped_key:
            self.live_state.save_idempotency(scoped_key, result.model_dump())
        return result

    def list_guests(self, event_id: str) -> list[GuestView]:
        """List all guests registered for an event."""
        self._get_event_or_404(event_id)
        guests = list(
            self.db.scalars(
                select(Guest).where(Guest.event_id == event_id).order_by(Guest.full_name)
            ).all()
        )
        return [GuestView.model_validate(g) for g in guests]

    def get_roster(self, event_id: str) -> EventRosterView:
        """Return full parties, guests, pairwise constraints, and live checked-in IDs."""
        self._get_event_or_404(event_id)
        parties = list(
            self.db.scalars(
                select(GuestParty)
                .where(GuestParty.event_id == event_id)
                .order_by(GuestParty.family_name)
            ).all()
        )
        guests = list(
            self.db.scalars(
                select(Guest).where(Guest.event_id == event_id).order_by(Guest.full_name)
            ).all()
        )
        constraints = list(
            self.db.scalars(
                select(GuestConstraint).where(GuestConstraint.event_id == event_id)
            ).all()
        )
        checked_in = sorted(self.live_state.get_checked_in_guest_ids(event_id))
        return EventRosterView(
            event_id=event_id,
            parties=[PartySummaryView.model_validate(p) for p in parties],
            guests=[GuestView.model_validate(g) for g in guests],
            constraints=[ConstraintSummaryView.model_validate(c) for c in constraints],
            checked_in_guest_ids=checked_in,
        )

    def patch_guest(
        self, event_id: str, guest_id: str, payload: GuestPatchRequest
    ) -> GuestView:
        """Update guest flags or pin assignment."""
        self._get_event_or_404(event_id)
        guest = self.db.get(Guest, guest_id)
        if guest is None or guest.event_id != event_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Guest '{guest_id}' not found in event '{event_id}'.",
            )
        if payload.clear_pin:
            guest.pinned_table_id = None
        elif payload.pinned_table_id is not None:
            tbl = self.db.get(VenueTable, payload.pinned_table_id)
            if tbl is None or tbl.event_id != event_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Unknown table '{payload.pinned_table_id}' for event.",
                )
            guest.pinned_table_id = tbl.table_id
        if payload.is_wheelchair is not None:
            guest.is_wheelchair = payload.is_wheelchair
        if payload.is_elderly is not None:
            guest.is_elderly = payload.is_elderly
        self.db.commit()
        self.db.refresh(guest)
        return GuestView.model_validate(guest)

    def apply_pin_target(self, event_id: str, payload: PinPartyRequest) -> dict[str, str | None]:
        """Assign or clear pinned_table_id for a guest or entire family party, returning prior pins."""
        self._get_event_or_404(event_id)
        if not payload.guest_id and not payload.party_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide either guest_id or party_id.",
            )
        if payload.target_table_id is not None:
            tbl = self.db.get(VenueTable, payload.target_table_id)
            if tbl is None or tbl.event_id != event_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Unknown target_table_id '{payload.target_table_id}'.",
                )

        prev_pins: dict[str, str | None] = {}
        if payload.guest_id:
            guest = self.db.get(Guest, payload.guest_id)
            if guest is None or guest.event_id != event_id:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Guest '{payload.guest_id}' not found.",
                )
            prev_pins[guest.guest_id] = guest.pinned_table_id
            guest.pinned_table_id = payload.target_table_id
        elif payload.party_id:
            members = list(
                self.db.scalars(
                    select(Guest).where(
                        Guest.event_id == event_id,
                        Guest.party_id == payload.party_id,
                    )
                ).all()
            )
            if not members:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Party '{payload.party_id}' has no guests.",
                )
            for m in members:
                prev_pins[m.guest_id] = m.pinned_table_id
                m.pinned_table_id = payload.target_table_id
        self.db.commit()
        return prev_pins

    def restore_pins(self, event_id: str, prev_pins: dict[str, str | None]) -> None:
        """Restore prior pinned_table_id values if a subsequent solve proved infeasible."""
        if not prev_pins:
            return
        for gid, tid in prev_pins.items():
            guest = self.db.get(Guest, gid)
            if guest is not None and guest.event_id == event_id:
                guest.pinned_table_id = tid
        self.db.commit()

    def check_in_guest(self, event_id: str, payload: CheckInRequest) -> CheckInView:
        """
        Record wedding-day QR check-in in ShadiLiveState and lock the guest's current
        table assignment so subsequent incremental/walk-in solves never move them.
        """
        self._get_event_or_404(event_id)
        guest = self.db.get(Guest, payload.guest_id)
        if guest is None or guest.event_id != event_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Guest '{payload.guest_id}' not found in event '{event_id}'.",
            )

        active_plan = self.db.scalar(
            select(SeatingPlan).where(
                SeatingPlan.event_id == event_id,
                SeatingPlan.is_active.is_(True),
            )
        )

        assigned_table_id: str | None = guest.pinned_table_id
        assigned_table_code: str | None = None
        seat_index: int | None = None

        if active_plan is not None:
            assignment = self.db.scalar(
                select(SeatAssignment).where(
                    SeatAssignment.plan_id == active_plan.plan_id,
                    SeatAssignment.guest_id == guest.guest_id,
                )
            )
            if assignment is not None:
                assigned_table_id = assignment.table_id
                seat_index = assignment.seat_index
                # Lock table so checked-in guest is never displaced
                guest.pinned_table_id = assignment.table_id
                self.db.commit()

        if assigned_table_id is not None:
            tbl = self.db.get(VenueTable, assigned_table_id)
            if tbl is not None:
                assigned_table_code = tbl.table_code

        record = self.live_state.record_checkin(
            event_id=event_id,
            guest_id=guest.guest_id,
            assigned_table_code=assigned_table_code,
        )

        return CheckInView(
            event_id=event_id,
            guest_id=guest.guest_id,
            full_name=guest.full_name,
            assigned_table_id=assigned_table_id,
            assigned_table_code=assigned_table_code,
            seat_index=seat_index,
            checked_in_at=record["checked_in_at"],
        )
