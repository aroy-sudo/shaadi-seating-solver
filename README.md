# Shaadi Seating Solver

An AI-assisted constraint-programming seating planner for large Indian winter weddings, built for the AWS Winter Hackathon. It solves a 400-guest, 45-table hall seating problem with **OR-Tools CP-SAT**, orchestrates multi-strategy optimization and late-RSVP patching via **AWS Step Functions**, persists state in **DynamoDB**, and visualizes thermal zones, wheelchair accessibility, family cohesion, and feud separations on an interactive **Next.js** 2D floorplan.

---

## Architecture Overview

```
+-----------------------+        HTTPS / REST        +---------------------------+
|  Next.js Frontend     | -------------------------> |  API Gateway (HTTP API)   |
|  (AWS Amplify)        | <------------------------- |  + CORS                   |
+-----------------------+     Poll /jobs/{jobId}     +-------------+-------------+
                                                                   |
                                                                   v
+-----------------------+     Claim-Check Metadata   +---------------------------+
|  DynamoDB             | <------------------------> |  api_handler Lambda       |
|  - ShaadiEvents       |   {eventId, jobId, ...}    |  (Seed, Get, Trigger SFN) |
|  - SeatingJobs        |                            +-------------+-------------+
+-----------^-----------+                                          | StartExecution
            |                                                      v
            | Read/Write Heavy Payloads              +---------------------------+
            |                                        |  AWS Step Functions       |
            +--------------------------------------- |  statemachine.asl.json    |
                                                     +-------------+-------------+
                                                                   |
                                                                   v
                                                     +---------------------------+
                                                     |  Dockerized Python 3.12   |
                                                     |  OR-Tools CP-SAT Lambdas  |
                                                     |  (Validate/Solve/Eval)    |
                                                     +---------------------------+
```

---

## Repository Layout

- [`contracts/`](contracts/) — Frozen data contracts (`api-spec.md`, `types.ts`, 400-guest demo fixture, reference job output, and `validate_contracts.py`).
- [`solver/`](solver/) — **Agent 1 (`feat/solver`)**: Python 3.12 OR-Tools CP-SAT solver, Dockerized Lambda handlers, and `pytest` suite.
- [`infra/`](infra/) — **Agent 2 (`feat/aws-infra`)**: AWS SAM template, Step Functions ASL definition, DynamoDB tables, HTTP API Gateway, and `api_handler/`.
- [`frontend/`](frontend/) — **Agent 3 (`feat/frontend`)**: Next.js + Tailwind CSS 2D floorplan UI and AWS Amplify config.

---

## Team Workflow

1. All 3 lanes branch off `main`:
   - `feat/solver` -> `solver/`
   - `feat/aws-infra` -> `infra/`
   - `feat/frontend` -> `frontend/`
2. Follow [`AGENTS.md`](AGENTS.md) strictly — do not edit files outside your lane or alter `/contracts/` unilaterally.
3. Validate contracts at any time:
   ```bash
   python3 contracts/validate_contracts.py
   ```

---

## Local Run Commands

### Validate Frozen Contracts
```bash
python3 contracts/validate_contracts.py
```

### Solver (`solver/`)
```bash
cd solver
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest
```

### Infrastructure (`infra/`)
```bash
cd infra
sam validate
sam build
sam deploy --guided
```

### Frontend (`frontend/`)
```bash
cd frontend
npm install
# Mock mode (reads /contracts/ fixtures):
NEXT_PUBLIC_USE_MOCK=true npm run dev
# Live API mode:
NEXT_PUBLIC_USE_MOCK=false NEXT_PUBLIC_API_URL=https://<api-id>.execute-api.<region>.amazonaws.com npm run dev
```
