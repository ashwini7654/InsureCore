# InsureCore Production Deployment, Security & Operations Guide

## 1. Target Architecture

- **Edge / TLS Termination**: Nginx (`infra/nginx/insurecore.conf`) terminates HTTPS (TLS 1.2/1.3 via Let's Encrypt/Certbot), enforces HSTS and security headers, limits request bodies to `10m`, and forwards `X-Request-Id`.
- **Public Routes**: `/` → `web:3000` (Next.js), `/api/` → `api:4000` (Express API).
- **Restricted Internal Services**: `postgres` and `redis` have no public host port bindings under `infra/docker-compose.prod.yml`; `/engine/` (`engine:8000`) is restricted to private/VPN CIDRs.
- **Document Storage Boundary**: Evidence objects are stored in a private bucket (`STORAGE_BUCKET`) accessed via short-lived HMAC-signed tokens.

## 2. Encrypted Backups & Restore Drills

- **Schedule**: Run `infra/scripts/backup-postgres.sh` daily via cron or scheduled job, storing encrypted `.sql.gz.enc` archives and `.sha256` checksums in off-host encrypted storage.
- **Key Management**: Store `BACKUP_ENCRYPTION_KEY` in a cloud KMS/secret manager—never commit keys to Git.
- **Restore Drill Procedure**:
  1. Provision an isolated staging PostgreSQL database (`TARGET_DATABASE_URL`).
  2. Run:
     ```bash
     TARGET_DATABASE_URL=postgresql://... BACKUP_ENCRYPTION_KEY=... ./infra/scripts/restore-postgres.sh ./backups/insurecore_<timestamp>.sql.gz.enc
     ```
  3. Verify row counts on `policies`, `claims`, `payments`, and `audit_logs`, then run `GET /ready` against the staging API.

## 3. Observability & Audit Alerting

- **Metrics**: `GET /metrics` (`apps/api/src/utils/metrics.ts`) exposes Prometheus metrics (`insurecore_http_requests_total`, `insurecore_http_request_duration_ms_sum`, `insurecore_auth_denials_total`, `insurecore_process_uptime_seconds`), scraped by `infra/observability/prometheus.yml`.
- **Alert Thresholds**:
  - `5xx` error rate > 1% over 5 minutes
  - Spike in `insurecore_auth_denials_total` (`401`/`403`)
  - `/ready` probe returning `503` (database disconnected)

## 4. Rollback Procedure

1. Re-deploy the previous immutable container tag (`vX.Y.Z`) from GHCR via `.github/workflows/release.yml`.
2. Verify `/health` and `/ready` return `200` before restoring traffic.
