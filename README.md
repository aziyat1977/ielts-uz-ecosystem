# IELTS-UZ Ecosystem 🎓

An AI-powered IELTS preparation platform for the Uzbekistan market, deployed on **GKE Autopilot** with autonomous AI agents, a Telegram Mini App, and a Svelte 5 PWA.

---

## Architecture

```
ielts-uz-ecosystem/
├── services/
│   ├── frontend/        # Svelte 5 PWA (IELTS practice UI)
│   ├── api-gateway/     # FastAPI — REST/gRPC gateway, auth, routing
│   ├── ai-agent/        # LangGraph + Vertex AI — content gen & feedback
│   ├── bot-service/     # Telegram Mini App + bot webhook handler
│   └── worker/          # Celery — async scoring & notifications
├── infra/
│   ├── terraform/       # GKE Autopilot, Cloud SQL, Redis, Artifact Registry
│   ├── k8s/             # Base manifests (namespace, RBAC, ExternalSecrets)
│   └── helm/            # Umbrella Helm chart (ielts-uz)
├── .github/workflows/   # CI/CD (build → push → deploy)
└── docker-compose.yml   # Local dev stack
```

## GCP Services Used

| Service | Purpose |
|---|---|
| GKE Autopilot | Container orchestration |
| Cloud SQL (PostgreSQL 15) | Primary database |
| Memorystore (Redis) | Cache + Celery broker |
| Artifact Registry | Docker image storage |
| Vertex AI (Gemini) | AI agent LLM backend |
| Secret Manager | Secrets (API keys, DB URL) |
| Cloud Load Balancing | Ingress + TLS termination |

---

## Quick Start (Local Dev)

### Prerequisites
- Docker Desktop
- `gcloud` CLI authenticated
- `helm` >= 3.14
- `terraform` >= 1.7
- `kubectl`

### 1. Clone and start local stack
```bash
git clone <repo-url>
cd ielts-uz-ecosystem
cp .env.example .env          # fill in your secrets
docker-compose up --build -d
```

### 2. Access services locally
| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API Gateway | http://localhost:8000 |
| AI Agent | http://localhost:8001 |
| Bot Webhook | http://localhost:8080 |

### 3. API Docs
- http://localhost:8000/docs (FastAPI Swagger UI)
- http://localhost:8001/docs (AI Agent endpoints)

---

## Deployment to GKE Autopilot

### Step 1 — Provision GCP infrastructure
```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # fill in your project details
terraform init
terraform plan
terraform apply
```

### Step 2 — Configure kubectl
```bash
gcloud container clusters get-credentials ielts-uz-cluster \
  --region <your-region> \
  --project <your-project-id>
```

### Step 3 — Deploy with Helm
```bash
# Staging
helm upgrade --install ielts-uz infra/helm/ielts-uz \
  -f infra/helm/ielts-uz/values.yaml \
  -f infra/helm/ielts-uz/values.dev.yaml \
  --namespace ielts-uz --create-namespace

# Production
helm upgrade --install ielts-uz infra/helm/ielts-uz \
  -f infra/helm/ielts-uz/values.yaml \
  -f infra/helm/ielts-uz/values.prod.yaml \
  --namespace ielts-uz-prod --create-namespace
```

---

## CI/CD Pipelines

| Workflow | Trigger | Action |
|---|---|---|
| `ci.yml` | Push to any branch | Lint + test + build all images |
| `cd-staging.yml` | Push to `main` | Auto-deploy to staging |
| `cd-prod.yml` | Manual / tag `v*` | Deploy to production (approval gate) |

---

## Environment Variables

See `.env.example` for all required variables. Secrets in production are stored in **GCP Secret Manager** and mounted via the ExternalSecrets operator.

---

## Localization

The platform supports **Uzbek (uz)**, **Russian (ru)**, and **English (en)**. i18n files are located at `services/frontend/src/lib/i18n/`.

---

## License

MIT
