# InsureCore

**InsureCore** is a modular digital insurance policy, underwriting, and claims management platform built with Next.js, Node.js/Express, PostgreSQL, Redis, and Python/FastAPI.

## Architecture Overview

```text
InsureCore/
├── apps/
│   ├── web/                  # Next.js 15 App Router frontend (TypeScript, Tailwind CSS, TanStack Query, Zod)
│   └── api/                  # Express.js TypeScript core business API, RBAC, claims state machine & Postgres layer
├── services/
│   └── python-engine/        # Python 3 FastAPI Decimal rating, eligibility & advisory claims analytics engine
├── infra/                    # Dockerfiles, Docker Compose, Nginx HTTPS reverse proxy, Prometheus & backup scripts
├── docs/                     # Architecture, security, workflow, API specs (OpenAPI/Postman) & incident runbooks
└── .env.example              # Safe environment variable template (no secrets)
```

## Quickstart

### 1. Run via Docker Compose
```bash
cp infra/.env.example infra/.env
docker compose -f infra/docker-compose.yml --env-file infra/.env up --build -d
```

### 2. Run Services Locally
- **Frontend (`apps/web`)**: `cd apps/web && npm install && npm run dev` (`http://localhost:3000`)
- **Backend API (`apps/api`)**: `cd apps/api && npm install && npm run dev` (`http://localhost:4000`)
- **Python Engine (`services/python-engine`)**: `cd services/python-engine && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000` (`http://localhost:8000`)

### 3. Run Verification Suites
- **Frontend**: `cd apps/web && npm run lint && npm run typecheck && npm test && npm run build`
- **Backend API**: `cd apps/api && npm run lint && npm run typecheck && npm test && npm run build`
- **Python Engine**: `cd services/python-engine && pytest -v`

## Documentation Index

- **Database & ER Diagram**: [docs/database.md](./docs/database.md)
- **Access Security & RBAC**: [docs/security.md](./docs/security.md)
- **Claims Workflow State Machine**: [docs/claims-workflow.md](./docs/claims-workflow.md)
- **Sandbox Integrations & Webhooks**: [docs/integrations.md](./docs/integrations.md)
- **API Specification & Postman Collection**: [docs/api/README.md](./docs/api/README.md) ([openapi.yaml](./docs/api/openapi.yaml))
- **Docker Stack**: [docs/docker.md](./docs/docker.md)
- **Git Change Governance**: [docs/governance.md](./docs/governance.md)
- **CI/CD Pipelines**: [docs/cicd.md](./docs/cicd.md)
- **Testing Strategy & Edge-Case Matrix**: [docs/testing.md](./docs/testing.md)
- **Production Deployment & Backups**: [docs/deployment.md](./docs/deployment.md)
- **Incident Response Runbooks**: [docs/incidents/runbooks.md](./docs/incidents/runbooks.md)
