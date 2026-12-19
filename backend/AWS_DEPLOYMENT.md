# Shadi Seating Resolver — Beginner-Friendly AWS Deployment Guide

This step-by-step guide walks you from a **brand-new AWS account** to a live, secured production deployment of the **Shadi Seating Resolver** (Python 3.12 + FastAPI MVC backend).

Every command is copy-pasteable and aligned with your current codebase:
- FastAPI MVC entry point: [app/main.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/main.py)
- Environment settings (`SHADI_*`): [app/config.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/config.py)
- JWT Auth & Middleware: [app/security/middleware.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/security/middleware.py) & [app/routers/auth_router.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/routers/auth_router.py)
- Database Schema: [sql/postgis_schema.sql](file:///Users/priyanshupandey/Desktop/untitled%20folder/sql/postgis_schema.sql)
- Full Architecture Blueprint: [Architecture.md](file:///Users/priyanshupandey/Desktop/untitled%20folder/Architecture.md)

---

## Architecture Overview & What Gets Deployed

| Component | Codebase File | AWS Service |
| :--- | :--- | :--- |
| **API Server + Spatial + CP-SAT Solver** | [app/main.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/main.py) | **AWS Lambda** (Container Image + AWS Lambda Web Adapter) |
| **HTTPS Ingress** | [app/routers/](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/routers) | **Amazon API Gateway (HTTP API)** or **Lambda Function URL** |
| **Authentication & RBAC** | [app/security/](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/security) | Built-in HS256 JWT + RBAC (`HOST`, `PLANNER`, `CHECKIN_STAFF`) — **Cognito is optional** |
| **Relational + Spatial Database** | [app/models/entities.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/models/entities.py) | **Amazon RDS PostgreSQL** (Free Tier) or **Aurora PostgreSQL Serverless v2 + PostGIS** |
| **Hot Live State (Check-ins / Idempotency)** | [app/models/live_state.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/models/live_state.py) | **Amazon DynamoDB** (`ShadiLiveState`, `PK`/`SK`, 24h TTL) |
| **Video / Floorplan Storage** | [app/integrations/aws_gateways.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/integrations/aws_gateways.py) | **Amazon S3** (encrypted, CORS-enabled, 30-day scan expiry) |
| **Container Registry** | `Dockerfile.api` | **Amazon ECR** |
| **Secrets & API Keys** | [app/config.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/config.py) | **AWS Secrets Manager** + Lambda Environment Variables |
| **Logs & Debugging** | — | **Amazon CloudWatch Logs** |
| **Async CV & Mega-Wedding Scale** *(Phase 2)* | [Architecture.md](file:///Users/priyanshupandey/Desktop/untitled%20folder/Architecture.md) | **AWS Step Functions**, **AWS Batch (Spot GPU)**, **Lambda GPU**, **ECS Fargate**, **WebSocket API** |

---

## Phase 0 — Complete Beginner Setup (Do Once)

### 0.1 Install Required Tools on Your Computer

On **macOS** (using [Homebrew](https://brew.sh)):

```bash
# 1. Install AWS CLI, Docker Desktop, PostgreSQL client, jq, and Node.js
brew install awscli postgresql@16 jq node
brew install --cask docker

# 2. Install AWS CDK CLI & WebSocket test client (wscat)
npm install -g aws-cdk wscat

# 3. Verify everything installed cleanly
aws --version
docker --version
psql --version
jq --version
cdk --version
```

> **Important:** Open **Docker Desktop** from Applications and wait until the status bar says **Engine running** before running any `docker` commands below.

*(On **Ubuntu/Debian Linux**, install `awscli`, `docker.io`, `docker-buildx`, `postgresql-client`, `jq`, and `nodejs` via `apt` / official AWS CLI v2 installer, then `npm install -g aws-cdk wscat`.)*

---

### 0.2 Create an AWS Account, Admin IAM User & \$5 Billing Alert

Never deploy using the AWS **root** email login directly from your terminal. Create an IAM user instead:

1. **Sign in** to the [AWS Console](https://console.aws.amazon.com/) with your root account.
2. **Set a \$5 Billing Alert (Safety Net):**
   - Top-right account menu -> **Billing and Cost Management** -> **Budgets** -> **Create a budget** -> **Zero spend budget** (or **Monthly cost budget** set to `5` USD) and enter your email.
3. **Create an IAM Admin User:**
   - Search for **IAM** in the top search bar -> **Users** -> **Create user**.
   - User name: `shadi-deployer` -> Click **Next**.
   - Select **Attach policies directly** -> Check **`AdministratorAccess`** -> **Next** -> **Create user**.
4. **Create Access Keys for CLI:**
   - Click on **`shadi-deployer`** -> **Security credentials** tab -> **Create access key**.
   - Choose **Command Line Interface (CLI)** -> Check confirmation -> **Create access key**.
   - Copy your **Access key ID** and **Secret access key** (you only see the secret once).

---

### 0.3 Configure AWS CLI in Your Terminal

Run this in your terminal and paste the keys from Step 0.2:

```bash
aws configure
```
When prompted, enter:
- **AWS Access Key ID:** `<paste your key>`
- **AWS Secret Access Key:** `<paste your secret>`
- **Default region name:** `ap-south-1` *(Mumbai — or `us-east-1` if you prefer)*
- **Default output format:** `json`

Verify it works and export helper variables for the rest of this guide:

```bash
export AWS_REGION="ap-south-1"
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "Connected! Account: ${AWS_ACCOUNT_ID} | Region: ${AWS_REGION}"
```

---

### 0.4 Get Your Google Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and click **Create API key**.
2. Copy the key (starts with `AIza...`) and keep it handy for Step 1.5.

---

### 0.5 Verify Your Local Tests Pass First

From inside your project folder (`/Users/priyanshupandey/Desktop/untitled folder`):

```bash
# Make sure your local tests pass before deploying
".venv/bin/pytest" -v
```
You should see `11 passed`.

---

## Phase 1 — Copy-Paste AWS CLI Deployment (Fastest Path)

This deploys a complete working backend (API + Auth + S3 + DynamoDB + PostgreSQL + Gemini Live Tagging) using clean AWS CLI commands—no CDK boilerplate required.

### Step 1: Create `Dockerfile.api`

Create a file named `Dockerfile.api` in your project root (`/Users/priyanshupandey/Desktop/untitled folder/Dockerfile.api`):

```dockerfile
# Dockerfile.api — Python 3.12 FastAPI MVC API + Spatial Engine + CP-SAT Solver for AWS Lambda
FROM public.ecr.aws/docker/library/python:3.12-slim

# AWS Lambda Web Adapter translates API Gateway / Function URL HTTP traffic to uvicorn on :8080
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:0.8.4 /lambda-adapter /opt/extensions/lambda-adapter

ENV PORT=8080 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# System libraries needed by shapely, psycopg, and ortools
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgeos-dev libpq-dev gcc g++ && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /var/task

RUN pip install --no-cache-dir uv

COPY pyproject.toml README.md ./
COPY app ./app
COPY sql ./sql

# Install core dependencies + AWS extras (boto3, geoalchemy2, psycopg[binary], alembic)
RUN uv pip install --system --no-cache ".[aws]"

EXPOSE 8080
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
```

---

### Step 2: Create an ECR Repository & Push the Docker Image

> **Apple Silicon (M1/M2/M3/M4 Mac) Pitfall:** Always pass `--platform linux/amd64 --provenance=false --sbom=false` to `docker buildx build`. Without `--provenance=false`, Docker adds multi-arch attestation manifests that AWS Lambda rejects with `The image manifest or media type is not supported`.

```bash
# 1. Create ECR repository
aws ecr create-repository \
  --repository-name shadi-api \
  --image-scanning-configuration scanOnPush=true \
  --region "$AWS_REGION" || true

# 2. Log Docker into ECR
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

# 3. Build and push the Lambda container image
export API_IMAGE_URI="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/shadi-api:v1"

docker buildx build \
  --platform linux/amd64 \
  --provenance=false \
  --sbom=false \
  -f Dockerfile.api \
  -t "$API_IMAGE_URI" \
  --push .
```

---

### Step 3: Create the S3 Bucket for Venue Scans & Floorplans

S3 bucket names must be globally unique across all of AWS, so we include your `${AWS_ACCOUNT_ID}`:

```bash
export S3_BUCKET="shadi-venues-${AWS_ACCOUNT_ID}-${AWS_REGION}"

# 1. Create S3 bucket
aws s3api create-bucket \
  --bucket "$S3_BUCKET" \
  --region "$AWS_REGION" \
  --create-bucket-configuration LocationConstraint="$AWS_REGION"

# 2. Block all public access (presigned URLs still work securely)
aws s3api put-public-access-block \
  --bucket "$S3_BUCKET" \
  --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# 3. Enable server-side encryption
aws s3api put-bucket-encryption \
  --bucket "$S3_BUCKET" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

# 4. Allow browser/app PUT uploads via presigned URLs (CORS)
aws s3api put-bucket-cors \
  --bucket "$S3_BUCKET" \
  --cors-configuration '{
    "CORSRules": [{
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["PUT", "GET", "HEAD"],
      "AllowedOrigins": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }]
  }'

# 5. Auto-delete raw walkthrough videos after 30 days (privacy & cost control)
aws s3api put-bucket-lifecycle-configuration \
  --bucket "$S3_BUCKET" \
  --lifecycle-configuration '{
    "Rules": [{
      "ID": "ExpireRawVenueScansAfter30Days",
      "Filter": {"Prefix": "venues/"},
      "Status": "Enabled",
      "Expiration": {"Days": 30}
    }]
  }'
```

*(Note: If you choose `us-east-1` as your region, omit `--create-bucket-configuration LocationConstraint=...` because `us-east-1` is the S3 default.)*

---

### Step 4: Create the DynamoDB Table (`ShadiLiveState`)

This stores wedding-day QR check-ins, active WebSocket connections, and 24-hour idempotency keys (`PK` + `SK` from [live_state.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/models/live_state.py)):

```bash
# 1. Create table (Pay-Per-Request: $0 when idle)
aws dynamodb create-table \
  --table-name ShadiLiveState \
  --attribute-definitions \
    AttributeName=PK,AttributeType=S \
    AttributeName=SK,AttributeType=S \
  --key-schema \
    AttributeName=PK,KeyType=HASH \
    AttributeName=SK,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --region "$AWS_REGION"

aws dynamodb wait table-exists --table-name ShadiLiveState --region "$AWS_REGION"

# 2. Enable automatic 24h TTL cleanup on `expires_at`
aws dynamodb update-time-to-live \
  --table-name ShadiLiveState \
  --time-to-live-specification "Enabled=true, AttributeName=expires_at" \
  --region "$AWS_REGION"
```

---

### Step 5: Generate Security Secrets & Store in AWS Secrets Manager

Generate cryptographically strong secrets for your JWT signing key (`SHADI_JWT_SECRET_KEY`), internal service key (`SHADI_SERVICE_API_KEY`), and database password:

```bash
export JWT_SECRET=$(openssl rand -hex 32)
export SERVICE_API_KEY=$(openssl rand -hex 24)
export DB_PASSWORD=$(openssl rand -hex 16)
export GEMINI_KEY="PASTE_YOUR_GEMINI_API_KEY_HERE"

# Save all app secrets safely in AWS Secrets Manager
aws secretsmanager create-secret \
  --name "shadi/prod/app-secrets" \
  --description "Gemini API Key, JWT Signing Key, Service API Key, and DB Password" \
  --secret-string "{
    \"GEMINI_API_KEY\": \"${GEMINI_KEY}\",
    \"JWT_SECRET_KEY\": \"${JWT_SECRET}\",
    \"SERVICE_API_KEY\": \"${SERVICE_API_KEY}\",
    \"DB_PASSWORD\": \"${DB_PASSWORD}\"
  }" \
  --region "$AWS_REGION"
```

---

### Step 6: Create the PostgreSQL Database

Choose **Option A** (easiest & AWS Free Tier eligible for learning/demos) or **Option B** (production Aurora Serverless v2 from [Architecture.md](file:///Users/priyanshupandey/Desktop/untitled%20folder/Architecture.md)).

#### Option A: RDS PostgreSQL 16 (Easiest for Beginners)

```bash
# 1. Create a free-tier-eligible db.t4g.micro PostgreSQL 16 instance
aws rds create-db-instance \
  --db-instance-identifier shadi-pg-db \
  --db-instance-class db.t4g.micro \
  --engine postgres \
  --engine-version 16.4 \
  --master-username shadiadmin \
  --master-user-password "$DB_PASSWORD" \
  --db-name shadi_resolver \
  --allocated-storage 20 \
  --storage-type gp3 \
  --publicly-accessible \
  --backup-retention-period 1 \
  --region "$AWS_REGION"

echo "Waiting for RDS PostgreSQL (takes ~4-6 minutes)..."
aws rds wait db-instance-available --db-instance-identifier shadi-pg-db --region "$AWS_REGION"

# 2. Fetch the DB endpoint
export DB_HOST=$(aws rds describe-db-instances \
  --db-instance-identifier shadi-pg-db \
  --query 'DBInstances[0].Endpoint.Address' --output text --region "$AWS_REGION")
echo "DB Endpoint: $DB_HOST"

# 3. Allow PostgreSQL port 5432 in the instance's default VPC security group
export DB_SG_ID=$(aws rds describe-db-instances \
  --db-instance-identifier shadi-pg-db \
  --query 'DBInstances[0].VpcSecurityGroups[0].VpcSecurityGroupId' --output text --region "$AWS_REGION")

aws ec2 authorize-security-group-ingress \
  --group-id "$DB_SG_ID" \
  --protocol tcp \
  --port 5432 \
  --cidr 0.0.0.0/0 \
  --region "$AWS_REGION" || true
```

> **Security Tip:** Once your demo is verified, replace `0.0.0.0/0` in `--cidr` with `<YOUR_IP>/32` or put Lambda inside the same VPC and allow only the Lambda security group.

#### How Tables Are Created (Important!)

Your app uses [spatial_types.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/models/spatial_types.py) (`SpatialGeometry` stored as JSON text) and automatically runs `init_db()` on startup in [app/main.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/main.py), which **creates all 9 tables (`users`, `events`, `venue_zones`, `venue_tables`, `guest_parties`, `guests`, `guest_constraints`, `seating_plans`, `seat_assignments`) automatically** on first request!

If you want to verify connectivity from your laptop with `psql` right now:
```bash
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p 5432 -U shadiadmin -d shadi_resolver -c "SELECT version();"
```

*(Note: If you later switch [spatial_types.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/models/spatial_types.py) to native PostGIS `geoalchemy2.Geometry` columns for `GIST` spatial queries in Aurora, apply [sql/postgis_schema.sql](file:///Users/priyanshupandey/Desktop/untitled%20folder/sql/postgis_schema.sql) instead using `psql -f sql/postgis_schema.sql`.)*

---

### Step 7: Create the IAM Execution Role for AWS Lambda

This gives your Lambda function permission to write logs, access your S3 bucket, read/write `ShadiLiveState` in DynamoDB, and trigger Step Functions:

```bash
# 1. Create trust policy allowing AWS Lambda to assume this role
cat > /tmp/lambda-trust.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {"Service": "lambda.amazonaws.com"},
    "Action": "sts:AssumeRole"
  }]
}
EOF

aws iam create-role \
  --role-name shadi-api-lambda-role \
  --assume-role-policy-document file:///tmp/lambda-trust.json || true

# 2. Attach CloudWatch Logs basic execution policy
aws iam attach-role-policy \
  --role-name shadi-api-lambda-role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

# 3. Attach least-privilege inline policy for S3, DynamoDB & Step Functions
cat > /tmp/shadi-app-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::${S3_BUCKET}/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query"
      ],
      "Resource": "arn:aws:dynamodb:${AWS_REGION}:${AWS_ACCOUNT_ID}:table/ShadiLiveState"
    },
    {
      "Effect": "Allow",
      "Action": ["states:SendTaskSuccess", "states:StartExecution"],
      "Resource": "*"
    }
  ]
}
EOF

aws iam put-role-policy \
  --role-name shadi-api-lambda-role \
  --policy-name shadi-api-permissions \
  --policy-document file:///tmp/shadi-app-policy.json

export LAMBDA_ROLE_ARN="arn:aws:iam::${AWS_ACCOUNT_ID}:role/shadi-api-lambda-role"
# Wait 10 seconds for IAM role propagation
sleep 10
```

---

### Step 8: Create the AWS Lambda Function & Expose HTTPS Endpoint

Now deploy the container image you pushed in Step 2, passing all `SHADI_*` environment variables defined in [app/config.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/config.py):

```bash
export DATABASE_URL="postgresql+psycopg://shadiadmin:${DB_PASSWORD}@${DB_HOST}:5432/shadi_resolver?sslmode=require"

# 1. Write Lambda env config JSON cleanly
cat > /tmp/lambda-env.json <<EOF
{
  "Variables": {
    "SHADI_DATABASE_URL": "${DATABASE_URL}",
    "SHADI_GEMINI_API_KEY": "${GEMINI_KEY}",
    "SHADI_GEMINI_MODEL": "gemini-2.5-flash",
    "SHADI_GEMINI_TIMEOUT_SECONDS": "15.0",
    "SHADI_REQUIRE_GEMINI_KEY": "true",
    "SHADI_JWT_SECRET_KEY": "${JWT_SECRET}",
    "SHADI_JWT_EXPIRE_MINUTES": "480",
    "SHADI_SERVICE_API_KEY": "${SERVICE_API_KEY}",
    "SHADI_USE_AWS_S3": "true",
    "SHADI_USE_AWS_DYNAMODB": "true",
    "SHADI_USE_AWS_STEPFUNCTIONS": "false",
    "SHADI_AWS_REGION": "${AWS_REGION}",
    "SHADI_S3_VENUES_BUCKET": "${S3_BUCKET}",
    "SHADI_DYNAMODB_TABLE_NAME": "ShadiLiveState",
    "SHADI_GRID_RESOLUTION_M": "0.25",
    "SHADI_WHEELCHAIR_EROSION_M": "0.60",
    "SHADI_ADJACENT_TABLE_THRESHOLD_M": "3.5",
    "SHADI_SOLVER_SEED": "42",
    "SHADI_SOLVER_MAX_TIME_SECONDS": "25.0",
    "SHADI_WALKIN_SOLVER_MAX_TIME_SECONDS": "1.8",
    "SHADI_DEFAULT_WALKIN_BUFFER_PCT": "0.05"
  }
}
EOF

# 2. Create Lambda function (3008 MB RAM gives fast CP-SAT solving & spatial grids)
aws lambda create-function \
  --function-name shadi-api \
  --package-type Image \
  --code ImageUri="$API_IMAGE_URI" \
  --role "$LAMBDA_ROLE_ARN" \
  --timeout 300 \
  --memory-size 3008 \
  --architectures x86_64 \
  --environment file:///tmp/lambda-env.json \
  --region "$AWS_REGION"

aws lambda wait function-active-v2 --function-name shadi-api --region "$AWS_REGION"

# 3. Create a public HTTPS URL via API Gateway HTTP API (recommended)
export HTTP_API_ID=$(aws apigatewayv2 create-api \
  --name shadi-http-api \
  --protocol-type HTTP \
  --target "arn:aws:lambda:${AWS_REGION}:${AWS_ACCOUNT_ID}:function:shadi-api" \
  --region "$AWS_REGION" \
  --query 'ApiId' --output text)

# Allow API Gateway to invoke your Lambda
aws lambda add-permission \
  --function-name shadi-api \
  --statement-id apigateway-invoke \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:${AWS_REGION}:${AWS_ACCOUNT_ID}:${HTTP_API_ID}/*/*" \
  --region "$AWS_REGION"

export API_URL="https://${HTTP_API_ID}.execute-api.${AWS_REGION}.amazonaws.com"
echo "LIVE API URL: ${API_URL}"
echo "SWAGGER DOCS: ${API_URL}/docs"
```

> **Note:** Your API is now live at `${API_URL}`! Because [AuthenticationMiddleware](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/security/middleware.py) protects all `/v1/*` endpoints directly inside FastAPI (using JWT Bearer tokens and `X-API-Key`), API Gateway forwards `Authorization` headers straight to Lambda without needing a separate Cognito authorizer.

### Updating Your Code Later (Redeploy in 2 Commands)

Whenever you edit Python files in `app/`, rebuild and update the Lambda:

```bash
docker buildx build --platform linux/amd64 --provenance=false --sbom=false -f Dockerfile.api -t "$API_IMAGE_URI" --push .
aws lambda update-function-code --function-name shadi-api --image-uri "$API_IMAGE_URI" --region "$AWS_REGION"
```

---

## Phase 2 — Production Environment Variables Reference (`SHADI_*`)

Every setting in [app/config.py](file:///Users/priyanshupandey/Desktop/untitled%20folder/app/config.py) maps to a `SHADI_`-prefixed environment variable:

| Variable | Recommended AWS Value | Purpose |
| :--- | :--- | :--- |
| `SHADI_DATABASE_URL` | `postgresql+psycopg://<user>:<pass>@<host>:5432/shadi_resolver?sslmode=require` | Connects SQLAlchemy to RDS / Aurora PostgreSQL |
| `SHADI_GEMINI_API_KEY` | `AIza...` (from Secrets Manager) | Google Gemini Vision key for `POST .../scan/tag-bev` |
| `SHADI_GEMINI_MODEL` | `gemini-2.5-flash` | Single-shot structured JSON vision model |
| `SHADI_GEMINI_TIMEOUT_SECONDS` | `15.0` | Timeout for Gemini API call |
| `SHADI_REQUIRE_GEMINI_KEY` | `true` | Enforce live Gemini tagging (`400`/`502` on missing/failed key instead of raw fallback) |
| `SHADI_JWT_SECRET_KEY` | 64-char hex (`openssl rand -hex 32`) | HS256 JWT signing secret |
| `SHADI_JWT_EXPIRE_MINUTES` | `480` | Access token lifetime (8 hours) |
| `SHADI_SERVICE_API_KEY` | 48-char hex (`openssl rand -hex 24`) | Secret for `X-API-Key` internal service calls (e.g. Step Functions) |
| `SHADI_USE_AWS_S3` | `true` | Enables real `boto3` S3 presigned upload URLs |
| `SHADI_USE_AWS_DYNAMODB` | `true` | Enables real `ShadiLiveState` DynamoDB reads/writes |
| `SHADI_USE_AWS_STEPFUNCTIONS` | `false` *(set `true` in Phase 3)* | Enables `SendTaskSuccess` on Step Functions task tokens |
| `SHADI_AWS_REGION` | `ap-south-1` | Target AWS region |
| `SHADI_S3_VENUES_BUCKET` | `shadi-venues-<account>-<region>` | KMS/AES-encrypted S3 bucket for scans & floorplans |
| `SHADI_DYNAMODB_TABLE_NAME` | `ShadiLiveState` | DynamoDB table name |
| `SHADI_GRID_RESOLUTION_M` | `0.25` | Pipeline B Dijkstra navigation grid resolution (meters) |
| `SHADI_WHEELCHAIR_EROSION_M` | `0.60` | Minimum 1.20m clear wheelchair aisle buffer (meters) |
| `SHADI_ADJACENT_TABLE_THRESHOLD_M` | `3.5` | Max table centroid distance for joint-family splits |
| `SHADI_SOLVER_SEED` | `42` | Deterministic CP-SAT seed |
| `SHADI_SOLVER_MAX_TIME_SECONDS` | `25.0` | Full CP-SAT solve budget |
| `SHADI_WALKIN_SOLVER_MAX_TIME_SECONDS` | `1.8` | `< 2s` wedding-day walk-in delta solve budget |
| `SHADI_DEFAULT_WALKIN_BUFFER_PCT` | `0.05` | Recommended 5% walk-in buffer capacity |

---

## Phase 3 — Enterprise Scale Blueprint (Step Functions, Spot GPU & CDK)

Once your Phase 1 API works end-to-end and you want the full automated video-to-3D pipeline from [Architecture.md](file:///Users/priyanshupandey/Desktop/untitled%20folder/Architecture.md), organize your AWS CDK infrastructure into 4 stacks under `infra/`:

1. **`NetworkDbStack`**: Private VPC + PrivateLink VPC Endpoints (S3, DynamoDB, Secrets Manager, Step Functions) + **Aurora PostgreSQL Serverless v2 (PostGIS)** + `ShadiLiveState` DynamoDB.
2. **`MediaCvStack`**: `SSE-KMS` S3 bucket (`event_bridge_enabled=True`) + **CloudFront** + **AWS Batch (Spot `g6.xlarge` / `g5.2xlarge`)** for COLMAP/Depth Anything V2 + **Lambda Managed Instances (GPU)** with SOCI lazy-loading for SAM2.
3. **`WorkflowStack`**: **AWS Step Functions (Standard)** orchestrating Pipeline A (with `.waitForTaskToken` HITL pause) + **SQS** -> Pipeline B/C (**10 GB RAM Lambda** + **ECS Fargate 16 vCPU** overflow for 1,500+ guests). Set `SHADI_USE_AWS_STEPFUNCTIONS=true` and pass `X-API-Key: <SHADI_SERVICE_API_KEY>` when internal workers call FastAPI endpoints.
4. **`ApiStack`**: **API Gateway HTTP API** + **API Gateway WebSocket API** (`$connect`, `$disconnect`, `$default` backed by `ShadiLiveState`), plus optional **Cognito** if you later want federated social/SSO login.

---

## Phase 4 — Step-by-Step Live Verification

Run these commands right after Step 8 finishes to verify auth, security middleware, S3 uploads, live Gemini tagging, Spatial Engine, and CP-SAT solving on AWS:

```bash
# 1. Public health check (should return {"status":"ok",...})
curl -sf "${API_URL}/health" | jq .

# 2. Verify security middleware blocks unauthenticated access (MUST return 401)
curl -i -s -o /dev/null -w "Unauthenticated HTTP status: %{http_code}\n" "${API_URL}/v1/events"

# 3. Register a PLANNER user and save the JWT access token
export JWT=$(curl -sf -X POST "${API_URL}/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "planner@mywedding.com",
    "password": "StrongPassword#2026",
    "full_name": "Lead Wedding Planner",
    "role": "PLANNER"
  }' | jq -r '.access_token')

echo "JWT acquired: ${JWT:0:25}..."

# 4. Verify /v1/auth/me works with the JWT
curl -sf "${API_URL}/v1/auth/me" \
  -H "Authorization: Bearer ${JWT}" | jq .

# 5. Create a wedding event
export EVENT_ID=$(curl -sf -X POST "${API_URL}/v1/events" \
  -H "Authorization: Bearer ${JWT}" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Meera & Aarav Grand Reception",
    "event_type": "RECEPTION",
    "event_date": "2026-12-28T19:00:00Z"
  }' | jq -r '.event_id')

echo "Created Event: $EVENT_ID"

# 6. Test REAL S3 Presigned Upload URL
export UPLOAD_URL=$(curl -sf -X POST "${API_URL}/v1/events/${EVENT_ID}/scan/upload-url" \
  -H "Authorization: Bearer ${JWT}" \
  -H "Content-Type: application/json" \
  -d '{"filename":"hall_walkthrough.mp4","content_type":"video/mp4"}' | jq -r '.upload_url')

echo "dummy video bytes" > /tmp/sample_hall.mp4
curl -i -X PUT -T /tmp/sample_hall.mp4 -H "Content-Type: video/mp4" "$UPLOAD_URL"

# 7. Test LIVE Gemini Vision BEV Tagging (uses SHADI_GEMINI_API_KEY on Lambda)
curl -sf -X POST "${API_URL}/v1/events/${EVENT_ID}/scan/tag-bev" \
  -H "Authorization: Bearer ${JWT}" \
  -H "Content-Type: application/json" \
  -d '{
    "hall_boundary": {"type": "Polygon", "coordinates": [[[0,0],[20,0],[20,16],[0,16],[0,0]]]},
    "detected_polygons": [
      {"poly_id": "POLY_01", "coordinates_m": [[7,13],[13,13],[13,15.5],[7,15.5]], "capacity": 8},
      {"poly_id": "POLY_02", "coordinates_m": [[3,8],[4.8,8],[4.8,9.8],[3,9.8]], "capacity": 8}
    ],
    "require_live_gemini": true
  }' | jq '{floorplan_status, tagging_source, degraded_fallback_used}'

# 8. Approve floorplan (runs Pipeline B wheelchair erosion & Dijkstra distances)
curl -sf -X POST "${API_URL}/v1/events/${EVENT_ID}/floorplan/approve" \
  -H "Authorization: Bearer ${JWT}" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .

# 9. Bulk import RSVPs (with Idempotency-Key saved to DynamoDB ShadiLiveState)
curl -sf -X POST "${API_URL}/v1/events/${EVENT_ID}/rsvps/bulk" \
  -H "Authorization: Bearer ${JWT}" \
  -H "Idempotency-Key: prod-rsvp-1" \
  -H "Content-Type: application/json" \
  -d '{
    "parties": [{"party_key": "p1", "family_name": "Kapoor Family", "side": "BRIDE", "vip_tier": "V_VIP"}],
    "guests": [
      {"guest_key": "g1", "party_key": "p1", "full_name": "Dada Kapoor", "is_wheelchair": true, "is_elderly": true},
      {"guest_key": "g2", "party_key": "p1", "full_name": "Meera Kapoor"}
    ]
  }' | jq .

# 10. Run CP-SAT Seating Solver & inspect explainability metrics
curl -sf -X POST "${API_URL}/v1/events/${EVENT_ID}/solve" \
  -H "Authorization: Bearer ${JWT}" \
  -H "Content-Type: application/json" \
  -d '{"mode": "FULL"}' | jq '{status, solver_time_ms, explainability}'
```

### Viewing Lambda Logs in Real Time

```bash
aws logs tail "/aws/lambda/shadi-api" --follow --region "$AWS_REGION"
```

---

## Phase 5 — Troubleshooting & Zero-Bill Cleanup

### Common Beginner Pitfalls

| Error | Cause | Fix |
| :--- | :--- | :--- |
| `The image manifest or media type is not supported` | Built on Apple Silicon Mac without disabling Docker provenance attestations | Rebuild with `--platform linux/amd64 --provenance=false --sbom=false` |
| `502 Bad Gateway` / Lambda timeout on first request | Lambda cannot reach RDS PostgreSQL port `5432` | Verify RDS security group allows port `5432` and `SHADI_DATABASE_URL` password/endpoint match |
| `400 Missing Gemini API key` on `/scan/tag-bev` | `SHADI_GEMINI_API_KEY` is blank while `SHADI_REQUIRE_GEMINI_KEY=true` | Update the Lambda env var or pass `X-Gemini-Api-Key: <key>` header |
| `401 Authentication required` | Missing `Authorization: Bearer <token>` header | Call `POST /v1/auth/login` first and include the token in `Authorization` |
| `403 Role 'CHECKIN_STAFF' is not authorized` | Calling planner-only routes (`/events`, `/solve`) with a staff token | Log in with a `HOST` or `PLANNER` user |

### Clean Up All AWS Resources (Avoid Ongoing Charges)

When you are done testing and want to delete everything:

```bash
# 1. Delete API Gateway & Lambda
aws apigatewayv2 delete-api --api-id "$HTTP_API_ID" --region "$AWS_REGION"
aws lambda delete-function --function-name shadi-api --region "$AWS_REGION"

# 2. Delete IAM Role & Policy
aws iam delete-role-policy --role-name shadi-api-lambda-role --policy-name shadi-api-permissions
aws iam detach-role-policy --role-name shadi-api-lambda-role --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
aws iam delete-role --role-name shadi-api-lambda-role

# 3. Empty & delete S3 bucket
aws s3 rm "s3://${S3_BUCKET}" --recursive
aws s3api delete-bucket --bucket "$S3_BUCKET" --region "$AWS_REGION"

# 4. Delete DynamoDB table, ECR repo, Secret & RDS instance
aws dynamodb delete-table --table-name ShadiLiveState --region "$AWS_REGION"
aws ecr delete-repository --repository-name shadi-api --force --region "$AWS_REGION"
aws secretsmanager delete-secret --secret-id "shadi/prod/app-secrets" --force-delete-without-recovery --region "$AWS_REGION"
aws rds delete-db-instance --db-instance-identifier shadi-pg-db --skip-final-snapshot --region "$AWS_REGION"
```
