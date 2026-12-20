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

## Shared image and live checks

Run from the repository root. The ECR repository named `shaadi-seating-solver`
must exist in the deployment region. Build the image once. SAM skips all three
image builds and the Makefile packages the frozen seed fixture into the API ZIP.

```bash
export AWS_REGION=ap-southeast-2
repo=$(aws ecr describe-repositories --repository-names shaadi-seating-solver --query 'repositories[0].repositoryUri' --output text)
aws ecr get-login-password | docker login --username AWS --password-stdin "${repo%/*}"
tag=$(date -u +%Y%m%d%H%M%S)
BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker build --platform linux/amd64 -t "$repo:$tag" solver
docker push "$repo:$tag"
digest=$(aws ecr describe-images --repository-name shaadi-seating-solver --image-ids imageTag="$tag" --query 'imageDetails[0].imageDigest' --output text)
cd infra
sam validate --lint && sam validate && sam build
sam deploy --stack-name shaadi-seating-solver --resolve-s3 --resolve-image-repos --capabilities CAPABILITY_IAM --parameter-overrides SolverImage="$repo@$digest"
api=$(aws cloudformation describe-stacks --stack-name shaadi-seating-solver --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' --output text)
python3 smoke.py "$api"
cd ../frontend
npx tsc --noEmit && NEXT_PUBLIC_USE_MOCK=false NEXT_PUBLIC_API_URL="$api" npm run build
```

Upload the contents of `frontend/out/` to the Amplify Hosting WEB branch.
Manual deployments require a new upload after a rebuild.

Each browser sends a locally generated UUID as an Authorization bearer token.
Use the same random UUID throughout an API test. The API hashes it to scope
the demo partition and returns the canonical public event ID. Anyone can start
a fresh session. This is a public synthetic demo without user authentication.
Clearing site data loses access to that session. Staged patches expire via TTL.
The two durable tables are retained on stack deletion.
