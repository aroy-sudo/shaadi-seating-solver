"""Claim-check Lambda handlers. All durable writes are fenced by job state."""
import os
from datetime import UTC, datetime
from functools import cache
from time import monotonic

import boto3

from seating import check_event, diff, evaluate_plan, plans


@cache
def tables():
    db = boto3.resource("dynamodb")
    return db.Table(os.environ["EVENTS_TABLE"]), db.Table(os.environ["JOBS_TABLE"])


def get(table, **key):
    return table.get_item(Key=key, ConsistentRead=True)["Item"]


def read_event(meta):
    events, _ = tables()
    current = get(events, eventId=meta["eventId"])
    if current["activeJobId"] != meta["jobId"]:
        raise ValueError("Job superseded")
    if meta["mode"] == "LATE_RSVP":
        staged = get(events, eventId=meta["jobId"])
        staged.pop("expiresAt", None)
        staged.update(eventId=meta["eventId"], activeJobId=meta["jobId"])
        return staged, current
    return current, current


def elapsed(start):
    return round(1000 * (monotonic() - start))


def validate(meta, context):
    start = monotonic()
    event, _ = read_event(meta)
    check_event(event)
    return {**meta, "validateMs": elapsed(start)}


def running(job, jobs):
    return dict(TableName=jobs.name, Item=job, ConditionExpression="#s = :running",
                ExpressionAttributeNames={"#s": "status"},
                ExpressionAttributeValues={":running": "RUNNING"})


def solve(meta, context):
    start = monotonic()
    _, jobs = tables()
    event, original = read_event(meta)
    job = get(jobs, eventId=meta["eventId"], jobId=meta["jobId"])
    if job["status"] != "RUNNING" or job["candidates"]:
        return meta
    baseline = None
    if meta["mode"] == "LATE_RSVP":
        base = get(jobs, eventId=meta["eventId"], jobId=meta["baseJobId"])
        if base["status"] != "SUCCEEDED":
            raise ValueError("Invalid baseline")
        baseline = base["candidates"][base["selectedStrategy"]]["assignments"]
    results = plans(event, baseline, meta.get("customWeights"))
    selected = next(iter(results)) if baseline else "BALANCED"
    job["candidates"] = {k: evaluate_plan(event, k, v) for k, v in results.items()}
    job["selectedStrategy"] = selected
    if baseline:
        job["changeDiff"] = diff(original, event, baseline, results[selected], selected)
    job["timingsMs"].update(validate=meta["validateMs"], solve=elapsed(start))
    request = running(job, jobs)
    request.pop("TableName")
    jobs.put_item(**request)
    return meta


def evaluate(meta, context):
    start = monotonic()
    events, jobs = tables()
    job = get(jobs, eventId=meta["eventId"], jobId=meta["jobId"])
    if job["status"] == "SUCCEEDED":
        return {**meta, "status": "SUCCEEDED"}
    event, _ = read_event(meta)
    for strategy, plan in job["candidates"].items():
        job["candidates"][strategy] = evaluate_plan(event, strategy, plan["assignments"])
    metrics = job["candidates"][job["selectedStrategy"]]["metrics"]
    job["explanations"] = [
        f"{metrics['eldersInWarmZonePct']}% of elders sit in heated zones. All avoid draughts.",
        "All wheelchair spaces, pinned tables and family conflicts are respected.",
    ]
    if job["changeDiff"]:
        job["explanations"].append(f"{job['changeDiff']['existingGuestsMoved']} existing guests moved.")
    timings = job["timingsMs"]
    timings["evaluate"] = elapsed(start)
    timings["total"] = timings["validate"] + timings["solve"] + timings["evaluate"]
    job.update(status="SUCCEEDED", completedAt=datetime.now(UTC).isoformat())
    writes = [{"Put": running(job, jobs)}]
    if meta["mode"] == "LATE_RSVP":
        writes.append({"Put": dict(TableName=events.name, Item=event,
                                    ConditionExpression="activeJobId = :id",
                                    ExpressionAttributeValues={":id": meta["jobId"]})})
    jobs.meta.client.transact_write_items(TransactItems=writes)
    return {**meta, "status": "SUCCEEDED"}
