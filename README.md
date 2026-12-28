# InsureCore

Digital Insurance Policy, Underwriting & Claims Management Platform.

## Monorepo Structure

```text
InsureCore/
├── apps/
│   ├── web/                  # Next.js App Router frontend (TypeScript, Tailwind CSS, TanStack Query, Zod)
│   └── api/                  # Node.js / Express core business API
├── services/
│   └── python-engine/        # Python / FastAPI premium, eligibility & claims analytics engine
├── infra/                    # Dockerfiles, Docker Compose, reverse proxy & deployment configs
├── docs/                     # Architecture diagrams, ERDs, OpenAPI specs & operational runbooks
└── .env.example              # Safe environment variable template (no secrets)
```

## Quick Start

1. Copy `.env.example` to `.env.local` inside `apps/web` (or `.env` at the root as services are added).
2. See `apps/web/README.md` for frontend setup, test, and build instructions.
