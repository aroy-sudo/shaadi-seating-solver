"""Live smoke test. Uses a fresh isolated demo session on every run."""
import json
import sys
import time
import uuid
from collections import Counter
from urllib.error import HTTPError
from urllib.request import Request, urlopen

url = sys.argv[1].rstrip("/")
headers = {"Authorization": f"Bearer {uuid.uuid4()}", "Content-Type": "application/json"}
path = "/events/winter-wedding-demo-400"


def request(route, expected, data=None):
    body = None if data is None else json.dumps(data).encode()
    try:
        reply = urlopen(Request(url + route, body, headers), timeout=20)
    except HTTPError as error:
        reply = error
    with reply:
        result = json.load(reply)
        assert reply.code == expected, (route, reply.code, result)
        print(route, reply.code, result.get("status", result.get("code", "")), flush=True)
        return result


def solve(route, data, count):
    start = time.monotonic()
    accepted = request(path + route, 202, data)
    print(accepted["executionArn"], flush=True)
    while time.monotonic() - start < 180:
        time.sleep(1.5)
        job = request(path + "/jobs/" + accepted["jobId"], 200)
        if job["status"] != "RUNNING":
            break
    assert job["status"] == "SUCCEEDED", job.get("errorMessage")
    print("Elapsed", round(time.monotonic() - start, 2), "s", job["timingsMs"], job["selectedStrategy"], job["changeDiff"])
    state = request(path, 200)
    assert state["activeJob"]["jobId"] == job["jobId"]
    event = state["event"]
    parties = {p["partyId"]: p for p in event["parties"]}
    tables = {t["tableId"]: t for t in event["tables"]}
    assert sum(p["size"] for p in parties.values()) == count and len(tables) == 45
    for candidate in job["candidates"].values():
        assigned = candidate["assignments"]
        assert assigned.keys() == parties.keys() and candidate["hardViolations"] == 0
        seats = Counter()
        for pid, party in parties.items():
            tid = assigned[pid]
            table = tables[tid]
            seats[tid] += party["size"] + party["wheelchairs"]
            assert seats[tid] <= table["capacity"]
            assert not party["elders"] or not table["nearDraught"]
            assert not party["wheelchairs"] or table["wheelchairAccessible"]
            assert party["pinnedTableId"] in (None, tid)
            assert all(assigned[enemy] != tid for enemy in party["mustAvoid"])
        assert sum(seats.values()) == candidate["metrics"]["seatsUsed"]
    print(count, "guests verified", len(parties), "parties", len(job["candidates"]), "plans")
    return job, job["candidates"][job["selectedStrategy"]]["assignments"]


request(path, 404)
request("/events/seed-demo", 201, {})
initial, before = solve("/solve", {"mode": "INITIAL"}, 400)
assert set(initial["candidates"]) == {"BALANCED", "WARMTH_FIRST", "FAMILY_FIRST"}
new = dict(partyId="P106", name="Late family", size=4, elders=1, wheelchairs=0,
           group="GROOM_EXTENDED", vip=False, mustAvoid=[], pinnedTableId=None)
patch = dict(baseJobId=initial["jobId"], addedParties=[new], newConflicts=[["P001", "P106"]])
request(path + "/rsvp-patch", 400, dict(patch, addedParties=[dict(new, partyId="P105")]))
updated, after = solve("/rsvp-patch", patch, 404)
diff = updated["changeDiff"]
assert diff["newGuestsSeated"] == 4 and after["P001"] != after["P106"]
assert diff["existingPartiesMoved"] == sum(after[k] != v for k, v in before.items())
assert diff["existingGuestsMoved"] == sum(m["size"] for m in diff["moves"])
request(path + "/rsvp-patch", 409, patch)
