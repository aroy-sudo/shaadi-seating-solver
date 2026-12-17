# Frontend Lane (`feat/frontend`)

**Owner:** Agent 3  
**Allowed Directory:** `/frontend/` only (do not edit `/contracts/`, `/solver/`, or `/infra/`).

## Scope

- Next.js + TypeScript + Tailwind CSS application
- Interactive 2D wedding hall floorplan (Stage, Heaters, Draught Zones, 45 Tables, party assignments, conflict/warmth/wheelchair overlays)
- Strategy selector (`WARMTH_FIRST`, `FAMILY_FIRST`, `BALANCED`) & late-RSVP patch simulator with move diff panel
- AWS Amplify deployment configuration (`amplify.yml`)

## Environment Modes & Verification

Create `.env.local` in `frontend/` (gitignored):

```bash
# Mock mode: reads frozen fixtures from /contracts/
NEXT_PUBLIC_USE_MOCK=true

# Live AWS mode: points to API Gateway HTTP API
# NEXT_PUBLIC_USE_MOCK=false
# NEXT_PUBLIC_API_URL=https://<api-id>.execute-api.<region>.amazonaws.com
```

Run locally:
```bash
cd frontend
npm install
npm run dev
```

Mandatory verification before finishing any task:
```bash
npx tsc --noEmit && npm run build
```
