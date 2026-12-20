import json
import sys
from decimal import Decimal
from pathlib import Path
from unittest.mock import Mock

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import handlers
from seating import check_event, diff, evaluate_plan, plans


@pytest.fixture
def event():
    return json.loads((ROOT.parent / "contracts/sample-event-400.json").read_text(), parse_int=Decimal)


def test_full_wedding(event):
    check_event(event)
    candidates = plans(event)
    assert set(candidates) == {"BALANCED", "WARMTH_FIRST", "FAMILY_FIRST"}
    for key, assignments in candidates.items():
        plan = evaluate_plan(event, key, assignments)
        assert len(assignments) == 105
        assert plan["metrics"]["seatsUsed"] == 408
        assert plan["metrics"]["totalCapacity"] == 450
        assert plan["hardViolations"] == 0


def test_late_family_no_moves_and_atomic_commit(event, monkeypatch):
    event.update(activeJobId="next", parties=event["parties"][:4])
    base = {p["partyId"]: p["pinnedTableId"] for p in event["parties"]}
    new = dict(event["parties"][0], partyId="P106", pinnedTableId=None, size=4)
    staged = dict(event, eventId="next", expiresAt=123, parties=event["parties"] + [new])
    events, jobs = Mock(), Mock()
    events.name, jobs.name = "Events", "Jobs"
    events.get_item.side_effect = lambda Key, **kw: {"Item": dict(staged if Key["eventId"] == "next" else event)}
    meta = dict(eventId=event["eventId"], jobId="next", mode="LATE_RSVP", baseJobId="previous")
    previous = dict(status="SUCCEEDED", selectedStrategy="BALANCED", candidates={"BALANCED": {"assignments": base}})
    job = dict(status="RUNNING", candidates={}, timingsMs={})
    jobs.get_item.side_effect = lambda Key, **kw: {"Item": previous if Key["jobId"] == "previous" else job}
    monkeypatch.setattr(handlers, "tables", lambda: (events, jobs))
    claim = handlers.validate(meta, None)
    assert handlers.solve(claim, None) == claim
    assert handlers.evaluate(claim, None) == {**claim, "status": "SUCCEEDED"}
    writes = jobs.meta.client.transact_write_items.call_args.kwargs["TransactItems"]
    assert len(writes) == 2 and all("ConditionExpression" in w["Put"] for w in writes)
    assert writes[1]["Put"]["Item"]["eventId"] == event["eventId"]
    assert "expiresAt" not in writes[1]["Put"]["Item"]
    assert job["selectedStrategy"] == "FAST_LOCAL_PATCH"
    assert job["changeDiff"]["newGuestsSeated"] == 4
    assert job["changeDiff"]["existingGuestsMoved"] == 0


def test_new_conflict_moves_only_smaller_party(event):
    p, q = event["parties"][:2]
    p.update(pinnedTableId=None, mustAvoid=[q["partyId"]])
    q.update(pinnedTableId=None, size=3, mustAvoid=[p["partyId"]])
    event["parties"] = [p, q]
    base = {"P001": "T05", "P002": "T05"}
    with pytest.raises(ValueError):
        evaluate_plan(event, "BALANCED", base)
    strategy, assignments = next(iter(plans(event, base).items()))
    assert strategy == "FULL_MIN_DISRUPTION"
    assert diff(event, event, base, assignments, strategy)["existingGuestsMoved"] == 2
    assert assignments["P002"] == "T05"


def test_invalid_party_rejected(event):
    event["parties"].append(event["parties"][0])
    with pytest.raises(ValueError):
        check_event(event)
