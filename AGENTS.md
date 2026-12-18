# AGENTS.md — Multi-Agent Collaboration Rules

This repository powers **Shaadi Seating Solver** (AWS Amplify + API Gateway HTTP API + AWS Step Functions + Dockerized Python OR-Tools Lambdas + DynamoDB). Three coding agents work in parallel inside isolated lanes. Follow these rules strictly to avoid merge conflicts and contract drift.

---

## 1. Frozen Contracts (`/contracts/`)

- `/contracts/` is the **single source of truth** for all JSON shapes, camelCase IDs (`eventId`, `jobId`, `tableId`, `partyId`), DynamoDB item schemas, and REST API routes.
- **Agents MUST NOT alter `/contracts/` schemas unilaterally.** If a schema change is genuinely required, stop and propose the change to the repo coordinator first before editing any contract file.
- Canonical contract files:
  - `contracts/api-spec.md` — 5 REST endpoints, HTTP methods, status codes, request/response bodies, and error shapes
  - `contracts/types.ts` — Frozen TypeScript interfaces
  - `contracts/sample-event-400.json` — 400-guest winter wedding fixture (`winter-wedding-demo-400`)
  - `contracts/sample-job-result.json` — Reference `SUCCEEDED` `SeatingJob` fixture
  - `contracts/validate_contracts.py` — Contract validator (must continue passing)

---

## 2. Strict Folder & Branch Ownership

Each agent may **ONLY** create/edit files inside its designated directory and branch:

| Agent | Directory | Git Branch | Stack & Scope |
| :--- | :--- | :--- | :--- |
| **Agent 1 (Solver)** | `/solver/` | `feat/solver` | Python 3.12 + OR-Tools CP-SAT + Docker Lambda handlers (`validate`, `solve`, `evaluate`, `rsvp_patch`) + `pytest`. **May ONLY edit `/solver/`.** |
| **Agent 2 (AWS Infra)** | `/infra/` | `feat/aws-infra` | AWS SAM `template.yaml`, `statemachine.asl.json`, IAM roles, DynamoDB tables (`ShaadiEvents`, `SeatingJobs`), API Gateway HTTP API + CORS, `api_handler/`. **May ONLY edit `/infra/`.** |
| **Agent 3 (Frontend)** | `/frontend/` | `feat/frontend` | Next.js + Tailwind CSS + interactive 2D floorplan UI + AWS Amplify (`amplify.yml`). Must support `NEXT_PUBLIC_USE_MOCK=true` reading `/contracts/` and live `NEXT_PUBLIC_API_URL`. **May ONLY edit `/frontend/`.** |

Do NOT modify root files (`README.md`, `AGENTS.md`, `.gitignore`) or another agent's directory from feature branches.

---

## 3. Step Functions Claim-Check Rule

- **Never** pass full 400-guest lists, table arrays, or full `assignments` maps in AWS Step Functions state inputs/outputs (Step Functions has a hard **256 KB** payload limit and bloated state histories hurt latency and observability).
- Store heavy payloads (`ShaadiEvent` and `SeatingJob` documents, including `candidates` and `assignments`) in **DynamoDB** (`ShaadiEvents` and `SeatingJobs` tables).
- Pass **only** lightweight claim-check metadata between Step Functions states:
  ```json
  {
    "eventId": "winter-wedding-demo-400",
    "jobId": "job-...",
    "mode": "INITIAL",
    "status": "RUNNING",
    "strategy": "BALANCED",
    "feasible": true
  }
  ```

---

## 4. Mandatory Verification Before Finishing Any Task

Every agent MUST run and pass its lane verification command before completing work or opening a PR:

- **Agent 1 (`solver/`)**:
  ```bash
  pytest
  ```
- **Agent 2 (`infra/`)**:
  ```bash
  sam validate
  ```
- **Agent 3 (`frontend/`)**:
  ```bash
  npx tsc --noEmit && npm run build
  ```

Also run `python3 contracts/validate_contracts.py` whenever verifying contract compatibility.

---

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`aroy-sudo/shaadi-seating-solver`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at repo root). See `docs/agents/domain.md`.
