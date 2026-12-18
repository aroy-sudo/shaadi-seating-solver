"""Tests for studio integration extensions: list events, seed-demo, roster, pin-party rollback, and OpenCV photo scan fallback."""

import io

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw


def _render_banquet_probe_png() -> bytes:
    """Create a realistic synthetic top-down banquet image with white tables on dark flooring."""
    img = Image.new("RGB", (900, 680), (48, 36, 30))
    draw = ImageDraw.Draw(img)
    # Stage platform at top
    draw.rectangle((270, 28, 630, 128), fill=(240, 224, 190))
    # 6 bright round/rectangular banquet tables
    for cx, cy in [(190, 260), (450, 260), (710, 260), (190, 490), (450, 490), (710, 490)]:
        draw.ellipse((cx - 48, cy - 48, cx + 48, cy + 48), fill=(245, 244, 240))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_seed_demo_list_roster_and_pin_party_rollback(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # 1. Seed rich demo reception
    seed_resp = client.post("/v1/events/seed-demo", headers=auth_headers)
    assert seed_resp.status_code == 201
    ev = seed_resp.json()
    eid = ev["event_id"]
    assert ev["floorplan_status"] == "APPROVED"

    # 2. List events includes seeded event
    list_resp = client.get("/v1/events", headers=auth_headers)
    assert list_resp.status_code == 200
    assert any(item["event_id"] == eid for item in list_resp.json())

    # 3. Roster exposes parties, guests, constraints, and check-ins
    roster = client.get(f"/v1/events/{eid}/roster", headers=auth_headers).json()
    assert len(roster["parties"]) == 6
    assert len(roster["guests"]) == 26
    assert len(roster["constraints"]) == 3

    # Active seating plan already solved with all 26 guests seated & 0 conflicts
    active_plan = client.get(
        f"/v1/events/{eid}/seating-plans/active", headers=auth_headers
    ).json()
    assert active_plan["status"] in ("OPTIMAL", "FEASIBLE")
    assert active_plan["explainability"]["conflict_violations"] == 0

    # 4. Pin party rollback when pinning feuding Sharma + Mehta to same table -> 422
    mehta = next(g for g in roster["guests"] if g["full_name"] == "Vikram Mehta")
    sharma = next(g for g in roster["guests"] if g["full_name"] == "Rajesh Sharma")
    first_table = active_plan["tables"][0]

    ok1 = client.post(
        f"/v1/events/{eid}/pin-party",
        headers=auth_headers,
        json={"guest_id": mehta["guest_id"], "target_table_id": first_table["table_id"]},
    )
    assert ok1.status_code == 200

    bad = client.post(
        f"/v1/events/{eid}/pin-party",
        headers=auth_headers,
        json={"guest_id": sharma["guest_id"], "target_table_id": first_table["table_id"]},
    )
    assert bad.status_code == 422
    assert bad.json()["reason"] in ("CONFLICT_CONSTRAINT_UNSATISFIABLE", "PINNED_ASSIGNMENT_CONFLICT", "CONSTRAINTS_INFEASIBLE")

    # Verify Sharma pin was rolled back so a normal solve still succeeds cleanly
    re_solve = client.post(
        f"/v1/events/{eid}/solve", headers=auth_headers, json={"mode": "FULL"}
    )
    assert re_solve.status_code == 200


def test_analyze_media_bridges_runners_and_filters_specks(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Tablecloths split by dark center runners bridge cleanly while string-light specks never form 1-seat tables."""
    img = Image.new("RGB", (740, 880), (118, 92, 74))
    draw = ImageDraw.Draw(img)
    # 4 rectangular tables with dark maroon center runners + 2 round tables with dark floral centers
    for cx, cy in [(380, 320), (380, 620)]:
        draw.ellipse((cx - 52, cy - 52, cx + 52, cy + 52), fill=(238, 224, 210))
        draw.ellipse((cx - 18, cy - 18, cx + 18, cy + 18), fill=(85, 22, 24))
    for cx, cy in [(380, 470), (540, 400), (540, 560)]:
        draw.rectangle((cx - 46, cy - 64, cx + 46, cy + 64), fill=(236, 222, 206))
        draw.rectangle((cx - 10, cy - 64, cx + 10, cy + 64), fill=(90, 20, 24))
    # Stray warm fairy-light specks that previously caused 1-seat virtual tables
    for sy in range(280, 740, 24):
        draw.ellipse((248, sy, 258, sy + 10), fill=(252, 240, 200))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    ev = client.post(
        "/v1/events",
        headers=auth_headers,
        json={"name": "Runner Bridge Scan", "event_type": "RECEPTION", "event_date": "2026-12-23T19:00:00Z"},
    ).json()
    resp = client.post(
        f"/v1/events/{ev['event_id']}/scan/analyze-media?auto_approve=true",
        headers=auth_headers,
        files={"file": ("runner_hall.png", buf.getvalue(), "image/png")},
    )
    assert resp.status_code == 200
    body = resp.json()
    table_features = [f for f in body["floorplan"]["features"] if f["properties"].get("feature_kind") == "TABLE"]
    assert 5 <= len(table_features) <= 7
    assert all(f["properties"]["capacity"] >= 6 for f in table_features)


def test_analyze_media_opencv_fallback_without_yolo_weights(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    ev = client.post(
        "/v1/events",
        headers=auth_headers,
        json={
            "name": "Local Photo Scan Test",
            "event_type": "SANGEET",
            "event_date": "2026-12-22T18:00:00Z",
        },
    ).json()
    eid = ev["event_id"]

    png_bytes = _render_banquet_probe_png()
    resp = client.post(
        f"/v1/events/{eid}/scan/analyze-media?auto_approve=true",
        headers=auth_headers,
        files={"file": ("hall_sample.png", png_bytes, "image/png")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["floorplan_status"] == "APPROVED"
    assert body["analysis_mode"] == "OPENCV_GEOMETRY_FALLBACK"
    assert body["tables_detected"] >= 6
    assert body["chairs_detected"] >= 24
    assert len(body["detection_boxes"]) > 0
