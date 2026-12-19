"""Pydantic v2 Views for RSVPs, Guests, Check-Ins, and Walk-In Fast Path."""

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


SideType = Literal["BRIDE", "GROOM", "MUTUAL"]
VIPTier = Literal["V_VIP", "VIP", "STANDARD"]
RSVPStatus = Literal["CONFIRMED", "DECLINED", "PENDING", "WALK_IN"]
ConstraintType = Literal["MUST_SIT_WITH", "PREFER_NEAR", "DO_NOT_SIT_WITH"]


class GuestPartyInput(BaseModel):
    """Family unit input inside bulk RSVP import."""

    party_key: str = Field(..., min_length=1, description="Client-side key to link guests in same bulk payload")
    family_name: str = Field(..., min_length=1, max_length=255)
    side: SideType
    vip_tier: VIPTier = "STANDARD"


class GuestInput(BaseModel):
    """Guest input inside bulk RSVP import."""

    guest_key: str = Field(..., min_length=1, description="Client-side key to link constraints")
    party_key: str | None = None
    full_name: str = Field(..., min_length=1, max_length=255)
    rsvp_status: RSVPStatus = "CONFIRMED"
    is_wheelchair: bool = False
    is_elderly: bool = False
    needs_highchair: bool = False
    pinned_table_code: str | None = None


class GuestConstraintInput(BaseModel):
    """Social constraint between two guests referenced by guest_key."""

    guest_a_key: str
    guest_b_key: str
    constraint_type: ConstraintType
    weight: int = Field(default=100, ge=1)


class BulkRSVPRequest(BaseModel):
    """Request payload for POST /v1/events/{id}/rsvps/bulk."""

    parties: list[GuestPartyInput] = Field(default_factory=list)
    guests: list[GuestInput] = Field(..., min_length=1)
    constraints: list[GuestConstraintInput] = Field(default_factory=list)


class BulkRSVPView(BaseModel):
    """Response for bulk RSVP import."""

    event_id: str
    parties_created: int
    guests_created: int
    constraints_created: int
    guest_id_map: dict[str, str] = Field(default_factory=dict)
    party_id_map: dict[str, str] = Field(default_factory=dict)
    idempotent_replay: bool = False


class GuestView(BaseModel):
    """Serialized guest view."""

    model_config = ConfigDict(from_attributes=True)

    guest_id: str
    event_id: str
    party_id: str | None
    full_name: str
    rsvp_status: str
    is_wheelchair: bool
    is_elderly: bool
    needs_highchair: bool
    age: int | None = None
    description: str | None = None
    seat_weight: int
    pinned_table_id: str | None


class CheckInRequest(BaseModel):
    """QR check-in payload for POST /v1/events/{id}/check-in."""

    guest_id: str


class CheckInView(BaseModel):
    """Check-in confirmation returned to staff scanner."""

    event_id: str
    guest_id: str
    full_name: str
    assigned_table_id: str | None = None
    assigned_table_code: str | None = None
    seat_index: int | None = None
    checked_in_at: str


class WalkInRequest(BaseModel):
    """Wedding-day unannounced guest fast-path request."""

    full_name: str = Field(..., min_length=1, max_length=255)
    family_name: str = Field(default="Walk-In Guest", min_length=1, max_length=255)
    side: SideType = "MUTUAL"
    vip_tier: VIPTier = "STANDARD"
    is_wheelchair: bool = False
    is_elderly: bool = False
    needs_highchair: bool = False
    age: int | None = Field(default=None, ge=0, le=120)
    description: str | None = Field(default=None, max_length=500)
    avoid_guest_ids: list[str] = Field(default_factory=list)
    allow_reshuffle: bool = False
    prefer_party_id: str | None = None


class WalkInView(BaseModel):
    """Fast-path walk-in seating assignment response."""

    event_id: str
    plan_id: str
    guest_id: str
    full_name: str
    assigned_table_id: str
    assigned_table_code: str
    seat_index: int
    solver_time_ms: int
    displaced_guests: int = 0
    is_wheelchair: bool = False
    is_elderly: bool = False
    age: int | None = None
    description: str | None = None
    avoided_guest_names: list[str] = Field(default_factory=list)


class PartySummaryView(BaseModel):
    """Family party summary included in /roster."""

    model_config = ConfigDict(from_attributes=True)

    party_id: str
    family_name: str
    side: str
    vip_tier: str


class ConstraintSummaryView(BaseModel):
    """Social constraint edge included in /roster."""

    model_config = ConfigDict(from_attributes=True)

    constraint_id: str
    guest_a_id: str
    guest_b_id: str
    constraint_type: str
    weight: int


class EventRosterView(BaseModel):
    """Complete event roster (parties, guests, constraints, checked-in status)."""

    event_id: str
    parties: list[PartySummaryView]
    guests: list[GuestView]
    constraints: list[ConstraintSummaryView]
    checked_in_guest_ids: list[str]


class GuestPatchRequest(BaseModel):
    """Patch a guest's pinned table or accessibility/elder flags."""

    pinned_table_id: str | None = None
    clear_pin: bool = False
    is_wheelchair: bool | None = None
    is_elderly: bool | None = None


class PinPartyRequest(BaseModel):
    """Pin/unpin a guest or entire family party to a table node and optionally re-solve."""

    party_id: str | None = None
    guest_id: str | None = None
    target_table_id: str | None = None
    resolve_now: bool = True
