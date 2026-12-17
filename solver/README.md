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
pip install -r requirements.txt
pytest
```

Remember: `pytest` MUST pass before finishing any task.
