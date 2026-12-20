# Solver Lane (`feat/solver`)

**Owner:** Agent 1  
**Allowed Directory:** `/solver/` only (do not edit `/contracts/`, `/infra/`, or `/frontend/`).

## Scope

- Python 3.12 + OR-Tools CP-SAT constraint solver
- Multi-strategy solve (`WARMTH_FIRST`, `FAMILY_FIRST`, `BALANCED`) & late-RSVP minimal-disruption patching (`FAST_LOCAL_PATCH`, `FULL_MIN_DISRUPTION`)
- Dockerized AWS Lambda handlers invoked by Step Functions using the Claim-Check pattern (read/write full payloads from DynamoDB `ShaadiEvents` / `SeatingJobs`, return only lightweight claim-check metadata)
- Unit & integration test suite under `solver/tests/`

## Local Setup & Verification

```bash
cd solver
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt pytest
pytest
```

Remember: `pytest` MUST pass before finishing any task.

Build the shared image from this directory with
`docker buildx build --platform linux/amd64 --provenance=false --sbom=false --load -t shaadi-solver .`.
The three Lambda commands are `handlers.validate`, `handlers.solve`, and
`handlers.evaluate`. All use `EVENTS_TABLE` and `JOBS_TABLE`.

The patch solver first freezes all existing assignments. If that fails, it
minimizes moved guests, breaking ties by moved parties, within ten seconds.
The evaluator checks the hard constraints again and commits the staged event
and successful job in one conditional DynamoDB transaction.
