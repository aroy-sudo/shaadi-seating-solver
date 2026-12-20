from copy import deepcopy
from decimal import Decimal
import base64
import hashlib
import json
import logging
import os
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import boto3
from botocore.exceptions import ClientError, BotoCoreError

db = boto3.resource("dynamodb")
events = db.Table(os.environ["EVENTS_TABLE"])
jobs = db.Table(os.environ["JOBS_TABLE"])
sfn = boto3.client("stepfunctions")
machine = os.environ["STATE_MACHINE"]
fixture = json.loads(Path(__file__).with_name("sample-event-400.json").read_text())
demo = fixture["eventId"]
running = {"ExpressionAttributeNames": {"#s": "status"},
           "ConditionExpression": "#s = :running"}


def now():
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def response(status, body):
    # Only the canonical ID is public. Storage keys isolate browser sessions.
    def public(item):
        if item is None:
            return None
        return {**{k: v for k, v in item.items() if k != "_previous"}, "eventId": demo}
    if "event" in body:
        body = {k: public(v) for k, v in body.items()}
    elif "eventId" in body:
        body = public(body)
    return {"statusCode": status, "headers": {"content-type": "application/json",
            "cache-control": "no-store"}, "body": json.dumps(body, default=float)}


def error(status, code, message):
    return response(status, {"code": code, "error": message})


def check(ok):
    if not ok:
        raise ValueError("Invalid request")


def apply_patch(event, data):
    check(set(data) <= {"baseJobId", "addedParties", "updatedParties", "newConflicts"})
    parties = {p["partyId"]: p for p in event["parties"]}
    tables = {t["tableId"] for t in event["tables"]}
    fields = set(event["parties"][0])
    changed = set()
    for key in ("addedParties", "updatedParties", "newConflicts"):
        check(isinstance(data.get(key, []), list))
    for key in ("addedParties", "updatedParties"):
        for change in data.get(key, []):
            check(isinstance(change, dict) and change.keys() <= fields)
            pid = change["partyId"]
            check(re.fullmatch(r"[A-Za-z0-9_-]{1,40}", pid) and pid not in changed)
            check((pid in parties) == (key == "updatedParties"))
            changed.add(pid)
            p = parties.setdefault(pid, {})
            p.update(change)
            check(p.keys() == fields and type(p["vip"]) is bool)
            for name in ("name", "group"):
                check(isinstance(p[name], str) and 0 < len(p[name].strip()) <= 100)
            for n in ("size", "elders", "wheelchairs"):
                check(type(p[n]) in (int, Decimal) and 0 <= p[n] <= p["size"] <= 20)
            check(p["size"] and (p["pinnedTableId"] is None or p["pinnedTableId"] in tables))
            check(isinstance(p["mustAvoid"], list) and len(p["mustAvoid"]) <= 120)
    check(len(parties) <= 150 and (changed or data.get("newConflicts")))
    for ids in data.get("newConflicts", []):
        check(isinstance(ids, list) and len(ids) == 2)
        a, b = ids
        check(a in parties and b in parties and a != b)
        for x, y in ((a, b), (b, a)):
            if y not in parties[x]["mustAvoid"]:
                parties[x]["mustAvoid"].append(y)
    for pid, p in parties.items():
        for other in p["mustAvoid"]:
            check(other in parties and other != pid)
            if pid not in parties[other]["mustAvoid"]:
                parties[other]["mustAvoid"].append(pid)
    event["parties"] = list(parties.values())
    check(len(json.dumps(event, default=float).encode()) < 200000)


def fail(key, message):
    try:
        jobs.update_item(Key=key, **running,
            UpdateExpression="SET #s=:failed, errorMessage=:msg, completedAt=:now",
            ExpressionAttributeValues={":running": "RUNNING", ":failed": "FAILED",
                                       ":msg": message, ":now": now()})
    except db.meta.client.exceptions.ConditionalCheckFailedException:
        pass


def get_job(eid, jid):
    key = {"eventId": eid, "jobId": jid}
    job = jobs.get_item(Key=key, ConsistentRead=True).get("Item")
    if job and job["status"] == "RUNNING" and time.time() - datetime.fromisoformat(job["createdAt"]).timestamp() > 150:
        fail(key, "Workflow deadline exceeded")
        job = jobs.get_item(Key=key, ConsistentRead=True)["Item"]
    if job and job["status"] == "FAILED" and job.get("_previous"):
        try:
            events.update_item(Key={"eventId": eid}, ConditionExpression="activeJobId=:failed",
                UpdateExpression="SET activeJobId=:prev, updatedAt=:now",
                ExpressionAttributeValues={":prev": job["_previous"], ":failed": jid, ":now": now()})
        except db.meta.client.exceptions.ConditionalCheckFailedException:
            pass
    return job


def handle(req):
    auth = req.get("headers", {}).get("authorization", "")
    if not re.fullmatch(r"Bearer [0-9a-fA-F-]{36}", auth):
        return error(401, "INVALID_REQUEST", "A browser session token is required.")
    eid = hashlib.sha256(auth.encode()).hexdigest() + "#" + demo
    path = req.get("pathParameters") or {}
    if path.get("eventId", demo) != demo:
        return error(404, "EVENT_NOT_FOUND", "Unknown event")
    if "jobId" in path:
        job = get_job(eid, path["jobId"])
        return response(200, job) if job else error(404, "JOB_NOT_FOUND", "Unknown job")
    route = req["routeKey"]
    raw = req.get("body") or "{}"
    check(len(raw) <= 32768)
    if req.get("isBase64Encoded"):
        raw = base64.b64decode(raw, validate=True)
    body = json.loads(raw)
    check(isinstance(body, dict))
    event = events.get_item(Key={"eventId": eid}, ConsistentRead=True).get("Item")
    if not event and route != "POST /events/seed-demo":
        return error(404, "EVENT_NOT_FOUND", "Seed the demo first")
    prev = event and event["activeJobId"]
    active = get_job(eid, prev) if prev else None
    if active and active["status"] == "FAILED" and active.get("_previous"):
        event = events.get_item(Key={"eventId": eid}, ConsistentRead=True)["Item"]
        prev = event["activeJobId"]
        active = get_job(eid, prev) if prev else None
    if route.startswith("GET "):
        return response(200, {"event": event, "activeJob": active})
    if active and active["status"] == "RUNNING":
        return error(409, "INVALID_JOB_STATE", "A seating job is already running.")
    stamp = now()
    guard = ({"ConditionExpression": "updatedAt=:old AND activeJobId=:id",
              "ExpressionAttributeValues": {":old": event["updatedAt"], ":id": prev}}
             if event else {"ConditionExpression": "attribute_not_exists(eventId)"})
    if route == "POST /events/seed-demo":
        check(not body)
        seeded = dict(fixture, eventId=eid, activeJobId=None, updatedAt=stamp)
        events.put_item(Item=seeded, **guard)
        return response(201, seeded)

    jid = "job-" + uuid.uuid4().hex
    key = {"eventId": eid, "jobId": jid}
    patch = route.endswith("/rsvp-patch")
    meta = dict(key, mode="LATE_RSVP" if patch else "INITIAL")
    if patch:
        base = body["baseJobId"]
        check(isinstance(base, str) and 0 < len(base) < 100)
        if base != prev or not active:
            if not get_job(eid, base):
                return error(404, "BASE_JOB_NOT_FOUND", "Unknown baseline")
            return error(409, "INVALID_JOB_STATE", "Refresh the current seating plan.")
        if active["status"] != "SUCCEEDED":
            return error(409, "INVALID_JOB_STATE", "A successful baseline is required.")
        meta["baseJobId"] = base
    else:
        check(body.keys() <= {"mode", "customWeights"} and body.get("mode", "INITIAL") == "INITIAL")
        if "customWeights" in body:
            weights = body["customWeights"]
            check(isinstance(weights, dict) and set(weights) == {"warmth", "vip", "family"})
            check(all(type(v) in (int, float) and 0 <= v <= 100 for v in weights.values()) and sum(weights.values()) > 0)
            meta["customWeights"] = weights

    arn = machine.replace(":stateMachine:", ":execution:") + ":" + jid
    job = dict(key, status="RUNNING", mode=meta["mode"], createdAt=stamp, completedAt=None,
               selectedStrategy="", executionArn=arn, candidates={}, changeDiff=None,
               explanations=[], errorMessage=None, timingsMs=dict.fromkeys(("validate","solve","evaluate","total"), 0),
               _previous=prev if active and active["status"] == "SUCCEEDED" else None)
    event.update(activeJobId=jid, updatedAt=stamp)
    writes = [{"Put": dict(TableName=events.name, Item=event, **guard)},
              {"Put": dict(TableName=jobs.name, Item=job, ConditionExpression="attribute_not_exists(jobId)")}]
    if patch:
        staged = dict(deepcopy(event), eventId=jid, expiresAt=int(time.time()) + 3600)
        apply_patch(staged, body)
        writes.append({"Put": dict(TableName=events.name, Item=staged, ConditionExpression="attribute_not_exists(eventId)")})
    db.meta.client.transact_write_items(TransactItems=writes)
    try:
        sfn.start_execution(stateMachineArn=machine, name=jid, input=json.dumps(meta))
    except (ClientError, BotoCoreError):
        logging.exception("StartExecution failed for %s", jid)
        fail(key, "Could not start workflow")
        get_job(eid, jid)
        return error(500, "STEP_FUNCTIONS_ERROR", "Unable to start solver.")
    return response(202, dict(key, status="RUNNING", executionArn=arn))


def lambda_handler(event, context):
    try:
        return handle(event)
    except (KeyError, ValueError, TypeError, RecursionError, OverflowError):
        return error(400, "VALIDATION_ERROR", "Check the request fields, party IDs, counts and conflicts.")
    except (db.meta.client.exceptions.TransactionCanceledException,
            db.meta.client.exceptions.ConditionalCheckFailedException):
        return error(409, "INVALID_JOB_STATE", "The event changed. Refresh and retry.")
    except Exception:
        logging.exception("API request failed")
        return error(500, "INTERNAL_ERROR", "Request failed.")
