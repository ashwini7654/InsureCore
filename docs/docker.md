# InsureCore Docker Stack

Containerized local, staging, and production-like deployment using multi-stage Dockerfiles, non-root runtime users, isolated bridge networking (`insurecore_net`), and health checks.

## Services

- `postgres` — PostgreSQL 16 with persistent volume `pg_data`, auto-initialized with `001_initial_schema.sql`, `002_audit_immutability.sql`, and `001_synthetic_seed.sql`.
- `redis` — Redis 7 with persistent AOF volume `redis_data`.
- `api` — Express TypeScript API (`:4000`, `/health`, `/ready`).
- `engine` — FastAPI Python rating & analytics engine (`:8000`, `/health`, `/ready`).
- `worker` — Lightweight background worker (`dist/worker.js`) with graceful `SIGINT`/`SIGTERM` shutdown.
- `web` — Next.js frontend (`:3000`).

## Local Startup & Teardown

```bash
cp infra/.env.example infra/.env

# Validate Compose configuration
docker compose -f infra/docker-compose.yml --env-file infra/.env config

# Build and start all services
docker compose -f infra/docker-compose.yml --env-file infra/.env up --build -d

# Inspect health and logs
docker compose -f infra/docker-compose.yml ps
docker compose -f infra/docker-compose.yml logs -f api engine worker

# Stop and remove containers (preserve volumes)
docker compose -f infra/docker-compose.yml down
```

## Staging / Production-Like Overlay

`infra/docker-compose.prod.yml` strips public port bindings from `postgres` and `redis` (`ports: !reset []`), enforces `restart: unless-stopped`, sets `NODE_ENV=production` / `APP_ENV=production`, and applies CPU/memory limits:

```bash
docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml --env-file infra/.env config
docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml --env-file infra/.env up --build -d
```
