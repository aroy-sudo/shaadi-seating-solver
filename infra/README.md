# Infrastructure Lane (`feat/aws-infra`)

**Owner:** Agent 2  
**Allowed Directory:** `/infra/` only (do not edit `/contracts/`, `/solver/`, or `/frontend/`).

## Scope

- AWS SAM `template.yaml`
- AWS Step Functions state machine (`statemachine.asl.json`) following the Claim-Check rule (pass only `{ eventId, jobId, mode, status, strategy, feasible }` between states)
- DynamoDB tables: `ShaadiEvents` (PK: `eventId`) and `SeatingJobs` (PK: `eventId`, SK: `jobId`)
- API Gateway HTTP API + CORS configuration
- `api_handler/` Lambda implementing the 5 frozen REST endpoints in `/contracts/api-spec.md`
- Least-privilege IAM roles

## Local Validation & Deployment

```bash
cd infra
sam validate
sam build
sam deploy --guided
```

Remember: `sam validate` MUST pass before finishing any task.
