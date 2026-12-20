"""One decision per party. Each wheelchair reserves one additional seat."""
from collections import Counter, defaultdict
from decimal import Decimal


def eligible(p, t):
    return ((not p["wheelchairs"] or t["wheelchairAccessible"])
            and (not p["pinnedTableId"] or t["tableId"] == p["pinnedTableId"])
            and (not p["elders"] or not t["nearDraught"])
            and p["size"] + p["wheelchairs"] <= t["capacity"])


def check_event(event):
    parties, tables = event["parties"], event["tables"]
    ids = {p["partyId"] for p in parties}
    if not ids or len(ids) != len(parties) or len({t["tableId"] for t in tables}) != len(tables):
        raise ValueError("Invalid party or table IDs")
    for p in parties:
        if not (0 < p["size"] and 0 <= p["elders"] <= p["size"]
                and 0 <= p["wheelchairs"] <= p["size"]
                and set(p["mustAvoid"]) <= ids - {p["partyId"]}
                and any(eligible(p, t) for t in tables)):
            raise ValueError("Invalid or unseatable party")
    if sum(p["size"] + p["wheelchairs"] for p in parties) > sum(t["capacity"] for t in tables):
        raise ValueError("Guest demand exceeds venue capacity")


def first_fit(event, strategy):
    """Start search with a legal packing when the CPU quota is tight."""
    assignments = {}
    used = Counter()
    groups = set()
    def priority(p):
        order = (p["elders"], p["group"])
        if strategy == "FAMILY_FIRST":
            order = order[::-1]
        elif strategy == "BALANCED":
            order = (bool(p["elders"]), p["group"], p["elders"])
        return bool(p["pinnedTableId"]), bool(p["wheelchairs"]), order, p["size"] + p["wheelchairs"]

    ordered = sorted(event["parties"], key=priority, reverse=True)
    for p in ordered:
        cost = p["size"] + p["wheelchairs"]
        options = [t for t in event["tables"] if eligible(p, t)
                   and used[t["tableId"]] + cost <= t["capacity"]
                   and all(assignments.get(other) != t["tableId"] for other in p["mustAvoid"])]
        if not options:
            return None
        table = max(options, key=lambda t: (
            (p["group"], t["tableId"]) in groups, used[t["tableId"]] + cost == t["capacity"],
            t["warmthScore"] if p["elders"] else -t["warmthScore"]))
        tid = assignments[p["partyId"]] = table["tableId"]
        used[tid] += cost
        groups.add((p["group"], tid))
    return assignments


def assign(event, strategy, weights, baseline=None, hint=None):
    from ortools.sat.python import cp_model

    model = cp_model.CpModel()
    parties = {p["partyId"]: p for p in event["parties"]}
    tables = {t["tableId"]: t for t in event["tables"]}
    seats = defaultdict(list)
    groups = defaultdict(list)
    choices = {}
    rewards = []
    local = strategy == "FAST_LOCAL_PATCH"
    for pid, p in parties.items():
        row = {}
        for tid, t in tables.items():
            if not eligible(p, t) or (local and pid in baseline and baseline[pid] != tid):
                continue
            x = row[tid] = model.new_bool_var("")
            seats[tid].append(x * int(p["size"] + p["wheelchairs"]))
            if baseline is None:
                groups[p["group"], tid].append(x)
                warmth = int(t["warmthScore"]) + 100 * (t["zone"] == "WARM_HEATER")
                front = 100 - int(100 * t["y"] / event["venue"]["height"])
                rewards.append(x * (weights["warmth"] * (1 + 5 * int(p["elders"])) * warmth
                                    + weights["vip"] * int(p["vip"]) * front * 5))
            elif pid in baseline and baseline[pid] != tid:
                rewards.append(-x * (int(p["size"]) * (len(parties) + 1) + 1))
            if hint and pid in hint:
                model.add_hint(x, int(hint[pid] == tid))
        model.add_exactly_one(row.values())
        choices[pid] = row
    for tid, terms in seats.items():
        model.add(sum(terms) <= int(tables[tid]["capacity"]))
    for pid, p in parties.items():
        for enemy in p["mustAvoid"]:
            for tid in choices[pid].keys() & choices[enemy].keys():
                model.add(choices[pid][tid] + choices[enemy][tid] <= 1)
    # Penalize scattering the same group across many tables.
    hinted_groups = {(parties[pid]["group"], tid) for pid, tid in (hint or {}).items()}
    for group, members in groups.items():
        occupied = model.new_bool_var("")
        if hint:
            model.add_hint(occupied, int(group in hinted_groups))
        model.add(sum(members) <= len(members) * occupied)
        rewards.append(-occupied * weights["family"] * 500)
    if rewards:
        model.maximize(sum(rewards))
    solver = cp_model.CpSolver()
    solver.parameters.num_search_workers = 1
    solver.parameters.cp_model_presolve = False
    solver.parameters.linearization_level = 0
    solver.parameters.random_seed = 42
    solver.parameters.max_time_in_seconds = 3 if local else (10 if baseline else 5)
    status = solver.solve(model)
    if local and status in (cp_model.INFEASIBLE, cp_model.UNKNOWN):
        return None
    if status == cp_model.UNKNOWN:
        raise TimeoutError("Search ended without a feasible plan")
    if status not in (cp_model.FEASIBLE, cp_model.OPTIMAL):
        raise ValueError(solver.status_name(status))
    return {pid: next(tid for tid, x in row.items() if solver.value(x))
            for pid, row in choices.items()}


def plans(event, baseline=None, custom=None):
    if baseline:
        local = assign(event, "FAST_LOCAL_PATCH", {}, baseline)
        if local:
            return {"FAST_LOCAL_PATCH": local}
        return {"FULL_MIN_DISRUPTION": assign(event, "FULL_MIN_DISRUPTION", {}, baseline, baseline)}
    balanced = {k: round(100 * v) for k, v in custom.items()} if custom else dict(warmth=40, family=40, vip=20)
    results = {}
    hint = None
    for strategy, weights in [
        ("WARMTH_FIRST", dict(warmth=85, family=10, vip=5)),
        ("FAMILY_FIRST", dict(warmth=10, family=85, vip=5)),
        ("BALANCED", balanced),
    ]:
        hint = results[strategy] = assign(event, strategy, weights, hint=first_fit(event, strategy) or hint)
    return results


def percent(value, total):
    return round(Decimal(100 * value) / total, 1) if total else Decimal(100)


def evaluate_plan(event, strategy, assignments):
    tables = {t["tableId"]: t for t in event["tables"]}
    parties = event["parties"]
    if set(assignments) != {p["partyId"] for p in parties}:
        raise ValueError("Incomplete assignments")
    occupancy, groups, seated = Counter(), Counter(), Counter()
    warm = elders = 0
    for p in parties:
        tid = assignments[p["partyId"]]
        t = tables[tid]
        occupancy[tid] += p["size"] + p["wheelchairs"]
        if (not eligible(p, t) or occupancy[tid] > t["capacity"]
                or any(assignments[e] == tid for e in p["mustAvoid"])):
            raise ValueError("Assignment violates a hard constraint")
        elders += p["elders"]
        if t["zone"] == "WARM_HEATER":
            warm += p["elders"]
        groups[p["group"]] += 1
        seated[p["group"], tid] += 1
    cohesion = sum(n for (g, _), n in seated.items() if n > 1 or groups[g] == 1)
    warmth = percent(warm, elders)
    family = percent(cohesion, len(parties))
    return dict(strategy=strategy, assignments=assignments, hardViolations=0,
                score=round((warmth + family) / 2, 1),
                metrics=dict(eldersInWarmZonePct=warmth, familyCohesionPct=family,
                             wheelchairCompliancePct=100, feudsSeparatedPct=100,
                             seatsUsed=sum(occupancy.values()),
                             totalCapacity=sum(t["capacity"] for t in tables.values())))


def diff(original, event, baseline, assignments, strategy):
    sizes = {p["partyId"]: p["size"] for p in original["parties"]}
    moves = []
    added = 0
    for p in event["parties"]:
        pid = p["partyId"]
        added += max(0, p["size"] - sizes.get(pid, 0))
        if pid in baseline and baseline[pid] != assignments[pid]:
            moves.append(dict(partyId=pid, partyName=p["name"], size=min(sizes[pid], p["size"]),
                              fromTableId=baseline[pid], toTableId=assignments[pid],
                              reason="Make room for the updated wedding party and honor seating constraints"))
    return dict(newGuestsSeated=added, existingGuestsMoved=sum(m["size"] for m in moves),
                existingPartiesMoved=len(moves), escalationTriggered=strategy == "FULL_MIN_DISRUPTION",
                moves=moves)
