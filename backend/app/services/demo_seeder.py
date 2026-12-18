"""
Service for seeding a rich, realistic Indian wedding banquet demo event
complete with Stage/Mandap, Buffet, Obstacle Pillar, Accessibility ramp, Bottleneck corridor,
8 real detected multi-shape tables with chair coordinates, 26 RSVP guests & CP-SAT initial solve.
"""

from __future__ import annotations

from datetime import datetime, timezone
import math
from typing import Any

from sqlalchemy.orm import Session

from app.controllers.floorplan_controller import FloorplanController
from app.controllers.rsvp_controller import RSVPController
from app.controllers.seating_controller import SeatingController
from app.models.entities import Event, VenueTable
from app.models.live_state import ShadiLiveStateRepository
from app.views.floorplan_views import (
    BEVTaggingRequest,
    GeminiPOIPointSchema,
    GeminiPOITaggingSchema,
    GeminiPolygonClassSchema,
    HITLApproveRequest,
    RawDetectedPolygon,
)
from app.views.rsvp_views import (
    BulkRSVPRequest,
    GuestConstraintInput,
    GuestInput,
    GuestPartyInput,
)
from app.views.seating_views import SolveRequest


def _octagon_coords(cx: float, cy: float, r: float = 0.85) -> list[list[float]]:
    pts: list[list[float]] = []
    for k in range(8):
        ang = (2.0 * math.pi * k) / 8.0 + math.pi / 8.0
        pts.append([round(cx + r * math.cos(ang), 3), round(cy + r * math.sin(ang), 3)])
    return pts


def _rect_coords(cx: float, cy: float, w: float = 2.0, h: float = 1.0) -> list[list[float]]:
    return [
        [round(cx - w / 2, 3), round(cy - h / 2, 3)],
        [round(cx + w / 2, 3), round(cy - h / 2, 3)],
        [round(cx + w / 2, 3), round(cy + h / 2, 3)],
        [round(cx - w / 2, 3), round(cy + h / 2, 3)],
    ]


def _chairs_around_round(cx: float, cy: float, r: float, count: int) -> list[list[float]]:
    return [
        [
            round(cx + (r + 0.36) * math.cos((2.0 * math.pi * k) / count), 3),
            round(cy + (r + 0.36) * math.sin((2.0 * math.pi * k) / count), 3),
        ]
        for k in range(count)
    ]


def _chairs_around_rect(cx: float, cy: float, w: float, h: float, count: int) -> list[list[float]]:
    # Arrange half along left vertical edge & half along right vertical edge for clean top-down legibility
    half = count // 2
    pts: list[list[float]] = []
    ys_left = [cy - h * 0.34 + (h * 0.68) * (i / max(1, half - 1)) for i in range(half)]
    for y in ys_left:
        pts.append([round(cx - w / 2 - 0.36, 3), round(y, 3)])
    rest = count - half
    ys_right = [cy + h * 0.34 - (h * 0.68) * (i / max(1, rest - 1)) for i in range(rest)]
    for y in ys_right:
        pts.append([round(cx + w / 2 + 0.36, 3), round(y, 3)])
    return pts


def seed_grand_ballroom_demo(
    db: Session,
    live_state: ShadiLiveStateRepository,
    owner_user_id: str,
) -> dict[str, Any]:
    """
    Create and solve a rich 14m x 12m Grand Ballroom Reception with 8 tables (round & rectangular),
    Stage/Mandap, Structural Pillar (creating authentic LOS sightline blocking), Buffet Counter,
    DJ Speaker, West Wheelchair Ramp, and 26 guests across 6 families.
    """
    hall_poly = {
        "type": "Polygon",
        "coordinates": [[[0.0, 0.0], [14.0, 0.0], [14.0, 12.0], [0.0, 12.0], [0.0, 0.0]]],
    }
    event = Event(
        host_user_id=owner_user_id,
        name="Meera & Rohan — Grand Ballroom",
        event_type="RECEPTION",
        event_date=datetime(2026, 12, 20, 19, 0, tzinfo=timezone.utc),
        scale_meters_per_pixel=0.014,
        hall_boundary=hall_poly,
        floorplan_status="PENDING_SCAN",
    )
    db.add(event)
    db.commit()
    db.refresh(event)

    table_specs = [
        ("POLY_01", "T01", "round", 3.2, 8.6, 8, "TABLE_ROUND"),
        ("POLY_02", "T02", "rect", 7.0, 8.6, 8, "TABLE_RECT"),
        ("POLY_03", "T03", "round", 10.6, 7.3, 6, "TABLE_ROUND"),  # behind pillar from stage!
        ("POLY_04", "T04", "rect", 3.2, 5.4, 8, "TABLE_RECT"),
        ("POLY_05", "T05", "round", 7.0, 5.4, 6, "TABLE_ROUND"),
        ("POLY_06", "T06", "round", 10.4, 4.4, 6, "TABLE_ROUND"),
        ("POLY_07", "T07", "round", 4.2, 2.3, 6, "TABLE_ROUND"),
        ("POLY_08", "T08", "rect", 9.0, 2.2, 8, "TABLE_RECT"),
    ]

    detected_polys: list[RawDetectedPolygon] = [
        RawDetectedPolygon(
            poly_id="POLY_STAGE",
            coordinates_m=[[4.2, 10.1], [9.8, 10.1], [9.8, 11.6], [4.2, 11.6]],
            capacity=8,
        ),
        RawDetectedPolygon(
            poly_id="POLY_BUFFET",
            coordinates_m=[[12.2, 3.2], [13.6, 3.2], [13.6, 8.6], [12.2, 8.6]],
            capacity=8,
        ),
        RawDetectedPolygon(
            poly_id="POLY_PILLAR",
            coordinates_m=[[8.9, 8.3], [9.5, 8.3], [9.5, 8.9], [8.9, 8.9]],
            capacity=8,
        ),
    ]
    poly_classes = [
        GeminiPolygonClassSchema(poly_id="POLY_STAGE", semantic_type="STAGE_MANDAP", confidence=0.98, label="Mandap & Stage"),
        GeminiPolygonClassSchema(poly_id="POLY_BUFFET", semantic_type="BUFFET_COUNTER", confidence=0.95, label="Royal Chaat & Buffet"),
        GeminiPolygonClassSchema(poly_id="POLY_PILLAR", semantic_type="PILLAR_OBSTACLE", confidence=0.92, label="Ballroom Pillar"),
    ]

    chairs_by_code: dict[str, list[list[float]]] = {}
    for pid, code, shape, cx, cy, cap, sem in table_specs:
        if shape == "rect":
            coords = _rect_coords(cx, cy, 1.35, 2.15)
            chairs_by_code[code] = _chairs_around_rect(cx, cy, 1.35, 2.15, cap)
        else:
            coords = _octagon_coords(cx, cy, 0.85)
            chairs_by_code[code] = _chairs_around_round(cx, cy, 0.85, cap)
        detected_polys.append(
            RawDetectedPolygon(poly_id=pid, coordinates_m=coords, capacity=cap)
        )
        poly_classes.append(
            GeminiPolygonClassSchema(poly_id=pid, semantic_type=sem, confidence=0.94, label=code)
        )

    point_pois = [
        GeminiPOIPointSchema(poi_type="WHEELCHAIR_RAMP", y=980.0, x=220.0, confidence=0.93, label="West Wheelchair Ramp"),
        GeminiPOIPointSchema(poi_type="EXIT_DOOR", y=985.0, x=500.0, confidence=0.94, label="South Grand Entrance"),
        GeminiPOIPointSchema(poi_type="WASHROOM_ENTRY", y=920.0, x=880.0, confidence=0.87, label="Restroom Corridor"),
        GeminiPOIPointSchema(poi_type="DJ_SPEAKER", y=120.0, x=140.0, confidence=0.66, label="DJ Booth & Speakers"),
    ]

    fp_ctrl = FloorplanController(db, live_state)
    fp_ctrl.tag_and_vectorize_bev(
        event.event_id,
        BEVTaggingRequest(
            hall_boundary=hall_poly,
            detected_polygons=detected_polys,
            mock_gemini_response=GeminiPOITaggingSchema(
                polygons=poly_classes,
                point_pois=point_pois,
            ),
        ),
    )

    # Persist real chair coordinates for every table before running Pipeline B Spatial Engine
    for tbl in db.query(VenueTable).filter(VenueTable.event_id == event.event_id).all():
        tbl.chair_positions = chairs_by_code.get(tbl.table_code, [])
    db.commit()

    fp_ctrl.approve_floorplan(event.event_id, HITLApproveRequest())

    # Bulk RSVP import withBride/Groom/Mutual sides, VIP tiers, Elderly, Wheelchair, Highchair, and Conflicts
    rsvp_ctrl = RSVPController(db, live_state)
    rsvp_ctrl.bulk_import_rsvps(
        event.event_id,
        BulkRSVPRequest(
            parties=[
                GuestPartyInput(party_key="p_kapoor", family_name="Kapoor Immediate (Bride)", side="BRIDE", vip_tier="V_VIP"),
                GuestPartyInput(party_key="p_singhania", family_name="Singhania Elders (Groom)", side="GROOM", vip_tier="VIP"),
                GuestPartyInput(party_key="p_sharma", family_name="Sharma Family", side="GROOM", vip_tier="STANDARD"),
                GuestPartyInput(party_key="p_mehta", family_name="Mehta Uncle Household", side="BRIDE", vip_tier="STANDARD"),
                GuestPartyInput(party_key="p_joshi", family_name="Joshi & Kids", side="MUTUAL", vip_tier="STANDARD"),
                GuestPartyInput(party_key="p_khanna", family_name="Khanna College Friends", side="BRIDE", vip_tier="VIP"),
            ],
            guests=[
                # Kapoor Immediate (5 guests, 1 wheelchair -> 6 seat weight, V_VIP)
                GuestInput(guest_key="k1", party_key="p_kapoor", full_name="Dada Kapoor", is_wheelchair=True, is_elderly=True),
                GuestInput(guest_key="k2", party_key="p_kapoor", full_name="Dadi Kapoor", is_elderly=True),
                GuestInput(guest_key="k3", party_key="p_kapoor", full_name="Rajiv Kapoor"),
                GuestInput(guest_key="k4", party_key="p_kapoor", full_name="Sunita Kapoor"),
                GuestInput(guest_key="k5", party_key="p_kapoor", full_name="Kabir Kapoor"),
                # Singhania Elders (4 guests, 1 wheelchair -> 5 weight)
                GuestInput(guest_key="s1", party_key="p_singhania", full_name="Nana Singhania", is_elderly=True),
                GuestInput(guest_key="s2", party_key="p_singhania", full_name="Nani Singhania", is_wheelchair=True, is_elderly=True),
                GuestInput(guest_key="s3", party_key="p_singhania", full_name="Arjun Singhania"),
                GuestInput(guest_key="s4", party_key="p_singhania", full_name="Kavita Singhania"),
                # Sharma Family (5 guests)
                GuestInput(guest_key="sh1", party_key="p_sharma", full_name="Rajesh Sharma", is_elderly=True),
                GuestInput(guest_key="sh2", party_key="p_sharma", full_name="Neeta Sharma"),
                GuestInput(guest_key="sh3", party_key="p_sharma", full_name="Aryan Sharma"),
                GuestInput(guest_key="sh4", party_key="p_sharma", full_name="Riya Sharma"),
                GuestInput(guest_key="sh5", party_key="p_sharma", full_name="Dev Sharma"),
                # Mehta Uncle (4 guests - Feud with Sharma!)
                GuestInput(guest_key="m1", party_key="p_mehta", full_name="Vikram Mehta"),
                GuestInput(guest_key="m2", party_key="p_mehta", full_name="Priya Mehta"),
                GuestInput(guest_key="m3", party_key="p_mehta", full_name="Ananya Mehta"),
                GuestInput(guest_key="m4", party_key="p_mehta", full_name="Sonia Mehta", is_elderly=True),
                # Joshi & Kids (4 guests, highchair)
                GuestInput(guest_key="j1", party_key="p_joshi", full_name="Nikhil Joshi"),
                GuestInput(guest_key="j2", party_key="p_joshi", full_name="Pooja Joshi"),
                GuestInput(guest_key="j3", party_key="p_joshi", full_name="Baby Aarav Joshi", needs_highchair=True),
                GuestInput(guest_key="j4", party_key="p_joshi", full_name="Tara Joshi"),
                # Khanna Friends (4 guests, VIP)
                GuestInput(guest_key="kh1", party_key="p_khanna", full_name="Siddharth Khanna"),
                GuestInput(guest_key="kh2", party_key="p_khanna", full_name="Mehek Khanna"),
                GuestInput(guest_key="kh3", party_key="p_khanna", full_name="Vivaan Nair"),
                GuestInput(guest_key="kh4", party_key="p_khanna", full_name="Zoya Ali"),
            ],
            constraints=[
                GuestConstraintInput(guest_a_key="sh1", guest_b_key="m1", constraint_type="DO_NOT_SIT_WITH", weight=100),
                GuestConstraintInput(guest_a_key="k3", guest_b_key="kh1", constraint_type="PREFER_NEAR", weight=80),
                GuestConstraintInput(guest_a_key="j1", guest_b_key="j3", constraint_type="MUST_SIT_WITH", weight=100),
            ],
        ),
        idempotency_key=f"demo-seed-{event.event_id}",
    )

    seating_ctrl = SeatingController(db, live_state)
    plan = seating_ctrl.solve_seating(event.event_id, SolveRequest(mode="FULL"))
    floorplan = fp_ctrl.get_floorplan(event.event_id)
    ev_view = db.get(Event, event.event_id)

    return {
        "event": ev_view,
        "floorplan": floorplan,
        "seating_plan": plan,
    }
