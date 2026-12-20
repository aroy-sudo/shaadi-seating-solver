# Shaadi Seating Solver

**AWS Winter Hacks · December 17–20, 2026**
[Open the live wedding hall](https://main.d2m0wj00x1fitv.amplifyapp.com/) · [API Gateway base URL](https://9atntlmt25.execute-api.ap-southeast-2.amazonaws.com) · [REST contract](contracts/api-spec.md)

How do you seat 400 guests at 45 tables for a winter wedding, then welcome four more relatives without making everyone change seats?

The planner keeps each party together, seats elders away from draughts, reserves an extra seat for every wheelchair at accessible tables, respects pinned tables and separates feuding relatives. It compares warmth, family cohesion and VIP preferences across three plans.

## Try it in a minute

1. Open the live hall and select **Run Initial Solve**. Compare the three seating priorities.
2. Open **Late-RSVP Test** and choose **Chacha's +4 Late Guests + Uncle Feud**.
3. Check the guest count, rule conflicts and moved guests. **Reset Demo** restores the original wedding in your browser session.

Use synthetic data only. The public demo isolates sessions with a random browser token. Anyone can start a session. The API base URL has no home page. Use the routes below or the [live smoke test](infra/smoke.py).

## Verified on AWS

| Scenario | Elapsed time including polling | Result |
| --- | ---: | --- |
| Warm initial solve | 19.35 s | 400 guests in 105 parties, 45 tables, three plans, zero hard violations |
| Four late arrivals and a new feud | 3.67 s | 404 guests, 114 ms solver time, zero existing guests moved, zero hard violations |

These are measured runs in Sydney (`ap-southeast-2`). The first cold solve took 33.48 s. The account capped Lambda memory at **512 MB**, so CP-SAT uses one worker and starts from a feasible seating hint when available.

`FAST_LOCAL_PATCH` freezes existing seats. If that fails, `FULL_MIN_DISRUPTION` searches for a plan that moves the fewest guests, breaking ties by parties moved, within a time limit. A feasible result may arrive before optimality is proven.

## Deployed architecture

```mermaid
flowchart TD
  A[Amplify Hosting · Next.js static export] -->|HTTPS| G[API Gateway HTTP API]
  G --> L[API Lambda]
  L -->|StartExecution| S[Step Functions Standard]
  L <-->|Seed and poll| D[(DynamoDB · ShaadiEvents and SeatingJobs)]
  S -->|Invoke in order| V[Validate Lambda]
  V --> C[Solve Lambda · OR-Tools CP-SAT]
  C --> E[Evaluate Lambda]
  V --> D
  C <--> D
  E -->|Conditional commit| D
  R[Shared Python 3.12 ECR image] -.-> V
  R -.-> C
  R -.-> E
```

The arrows between solver steps show execution order. Step Functions invokes each Lambda using a different command from one image. The **Claim-Check** pattern keeps full events and assignments in DynamoDB. Only IDs, mode and small control fields travel between steps. A conditional transaction commits a successful RSVP plan together with the updated event. Stale baseline requests return HTTP 409.

The deployed path uses [infra](infra/), [solver](solver/) and [frontend](frontend/). The separate FastAPI venue studio in [backend](backend/) is optional.

## Run locally

Use Node.js 22 and Python 3.12. From the repository root, start the fixture-backed UI without AWS credentials.

```bash
cd frontend
npm ci
npm test
NEXT_PUBLIC_USE_MOCK=true npm run dev
```

Open [localhost:3000](http://localhost:3000). To test the Python optimizer independently, run from the repository root in another terminal.

```bash
python3 contracts/validate_contracts.py
cd solver
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt pytest
pytest
```

## Deploy or verify AWS

1. Configure the AWS CLI for Sydney and install Docker, Make and SAM CLI. For a fresh account, create the ECR repository with `aws ecr create-repository --repository-name shaadi-seating-solver --region ap-southeast-2`. Deployment can incur charges.
2. Follow the [image build and SAM deployment commands](infra/README.md#shared-image-and-live-checks). Use the stack's `ApiUrl` for your own deployment. The stack provisions two named tables, four Lambda functions, the workflow, HTTP API, IAM roles and CloudWatch log groups.
3. To verify the current deployment, run `python3 infra/smoke.py https://9atntlmt25.execute-api.ap-southeast-2.amazonaws.com`. It creates an isolated session, seeds the event, solves, polls and checks the RSVP result.
4. Build the frontend with the following public settings. Upload a ZIP containing the **contents** of `frontend/out/` to Amplify Hosting as a manual static deployment.

```bash
cd frontend
npm ci
NEXT_PUBLIC_USE_MOCK=false NEXT_PUBLIC_API_URL=https://9atntlmt25.execute-api.ap-southeast-2.amazonaws.com npm run build
```

For direct API requests, reuse one random UUID as `Authorization: Bearer <uuid>`. Start with `POST /events/seed-demo`, then `POST /events/{eventId}/solve`. Poll `GET /events/{eventId}/jobs/{jobId}` and use the successful job ID for `POST /events/{eventId}/rsvp-patch`.

## AI Tools Used

- **OpenAI Codex** assisted with architecture review, implementation, tests, AWS deployment, browser verification and documentation.
- **AWS MCP Server** supplied official AWS skills and service documentation for deployment and troubleshooting.
- **Google Gemini Vision** is integrated into the optional venue-analysis backend. The deployed seating workflow uses OR-Tools CP-SAT for seating decisions.
