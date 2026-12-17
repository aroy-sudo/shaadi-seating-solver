#!/usr/bin/env python3
"""Standalone contract validator for Shaadi Seating Solver (Python stdlib only)."""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

CONTRACTS_DIR = Path(__file__).resolve().parent
EVENT_FILE = CONTRACTS_DIR / "sample-event-400.json"
JOB_FILE = CONTRACTS_DIR / "sample-job-result.json"

REQUIRED_CANDIDATE_KEYS = {"WARMTH_FIRST", "FAMILY_FIRST", "BALANCED"}
VALID_TABLE_ZONES = {"WARM_HEATER", "NEUTRAL", "DRAUGHT"}


def main() -> int:
    try:
        event = json.loads(EVENT_FILE.read_text(encoding="utf-8"))
        job = json.loads(JOB_FILE.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: Failed to parse contract JSON files: {exc}", file=sys.stderr)
        return 1

    # --- Validate sample-event-400.json ---
    assert event["eventId"] == "winter-wedding-demo-400", "Unexpected eventId"
    tables = event["tables"]
    parties = event["parties"]

    assert len(tables) == 45, f"Expected 45 tables, found {len(tables)}"
    tables_by_id = {t["tableId"]: t for t in tables}
    assert len(tables_by_id) == len(tables), "Duplicate tableId detected"

    accessible_tables = [t for t in tables if t["wheelchairAccessible"]]
    assert len(accessible_tables) >= 12, (
        f"Expected >=12 wheelchairAccessible tables, found {len(accessible_tables)}"
    )
    for t in tables:
        assert t["zone"] in VALID_TABLE_ZONES, f"Invalid zone {t['zone']} on {t['tableId']}"

    parties_by_id = {p["partyId"]: p for p in parties}
    assert len(parties_by_id) == len(parties), "Duplicate partyId detected"

    total_guests = sum(p["size"] for p in parties)
    assert total_guests == 400, f"Expected total guests == 400, found {total_guests}"

    total_elders = sum(p["elders"] for p in parties)
    assert total_elders >= 35, f"Expected >=35 elders, found {total_elders}"

    total_wheelchairs = sum(p["wheelchairs"] for p in parties)
    assert total_wheelchairs == 8, f"Expected 8 wheelchairs, found {total_wheelchairs}"

    feud_pairs = set()
    for p in parties:
        if p["pinnedTableId"] is not None:
            assert p["pinnedTableId"] in tables_by_id, (
                f"Party {p['partyId']} pinnedTableId {p['pinnedTableId']} not in tables"
            )
        for avoid_id in p["mustAvoid"]:
            assert avoid_id in parties_by_id, (
                f"Party {p['partyId']} references unknown mustAvoid partyId {avoid_id}"
            )
            assert avoid_id != p["partyId"], f"Party {p['partyId']} cannot avoid itself"
            assert p["partyId"] in parties_by_id[avoid_id]["mustAvoid"], (
                f"Feud {p['partyId']} <-> {avoid_id} is not bidirectional"
            )
            feud_pairs.add(tuple(sorted((p["partyId"], avoid_id))))

    assert len(feud_pairs) >= 6, f"Expected >=6 bidirectional feud pairs, found {len(feud_pairs)}"

    # --- Validate sample-job-result.json ---
    assert job["eventId"] == event["eventId"], "Job eventId does not match event"
    assert job["status"] == "SUCCEEDED", f"Expected SUCCEEDED job, got {job['status']}"

    candidates = job["candidates"]
    missing_strategies = REQUIRED_CANDIDATE_KEYS - set(candidates.keys())
    assert not missing_strategies, f"Missing candidate strategies: {missing_strategies}"

    for strategy_name, plan in candidates.items():
        assert plan["strategy"] == strategy_name, f"Mismatched strategy field in {strategy_name}"
        assert plan["hardViolations"] == 0, f"{strategy_name} reports non-zero hardViolations"

        assignments = plan["assignments"]
        assert set(assignments.keys()) == set(parties_by_id.keys()), (
            f"{strategy_name} does not assign 100% of parties"
        )

        table_occupancy = defaultdict(int)
        table_members = defaultdict(set)

        for pid, tid in assignments.items():
            assert tid in tables_by_id, f"{strategy_name}: unknown tableId {tid} for {pid}"
            p = parties_by_id[pid]
            t = tables_by_id[tid]

            # Wheelchair accessibility
            if p["wheelchairs"] > 0:
                assert t["wheelchairAccessible"], (
                    f"{strategy_name}: wheelchair party {pid} assigned to non-accessible {tid}"
                )

            # Pinned table constraint
            if p["pinnedTableId"] is not None:
                assert tid == p["pinnedTableId"], (
                    f"{strategy_name}: pinned party {pid} assigned to {tid} instead of {p['pinnedTableId']}"
                )

            table_occupancy[tid] += p["size"] + p["wheelchairs"]
            table_members[tid].add(pid)

        # Capacity + wheelchair buffer constraint
        for tid, used_seats in table_occupancy.items():
            cap = tables_by_id[tid]["capacity"]
            assert used_seats <= cap, (
                f"{strategy_name}: table {tid} over capacity ({used_seats} > {cap})"
            )

        # Zero feud collisions at same table
        for tid, member_ids in table_members.items():
            for pid in member_ids:
                for enemy_id in parties_by_id[pid]["mustAvoid"]:
                    assert enemy_id not in member_ids, (
                        f"{strategy_name}: feud collision {pid} & {enemy_id} both at {tid}"
                    )

        # Verify reported seatsUsed & totalCapacity match
        expected_seats_used = sum(p["size"] + p["wheelchairs"] for p in parties)
        expected_total_cap = sum(t["capacity"] for t in tables)
        assert plan["metrics"]["seatsUsed"] == expected_seats_used, (
            f"{strategy_name}: seatsUsed mismatch"
        )
        assert plan["metrics"]["totalCapacity"] == expected_total_cap, (
            f"{strategy_name}: totalCapacity mismatch"
        )
        assert plan["metrics"]["wheelchairCompliancePct"] == 100.0, (
            f"{strategy_name}: wheelchairCompliancePct must be 100.0"
        )
        assert plan["metrics"]["feudsSeparatedPct"] == 100.0, (
            f"{strategy_name}: feudsSeparatedPct must be 100.0"
        )

    # Validate changeDiff references if present
    if job.get("changeDiff") is not None:
        for move in job["changeDiff"]["moves"]:
            assert move["partyId"] in parties_by_id, f"Invalid move partyId {move['partyId']}"
            assert move["fromTableId"] in tables_by_id, f"Invalid fromTableId {move['fromTableId']}"
            assert move["toTableId"] in tables_by_id, f"Invalid toTableId {move['toTableId']}"

    print(
        f"OK: Contracts valid — {len(parties)} parties ({total_guests} guests, "
        f"{total_elders} elders, {total_wheelchairs} wheelchairs, {len(feud_pairs)} feud pairs), "
        f"{len(tables)} tables ({len(accessible_tables)} wheelchair-accessible), "
        f"{len(candidates)} candidate plans verified."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
