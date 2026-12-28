# InsureCore CI/CD Pipeline

## 1. Continuous Integration (`.github/workflows/ci.yml`)

Triggered on every pull request and push to `main` (plus `workflow_dispatch`):

| Job | Scope | Checks Run |
| :--- | :--- | :--- |
| `web` | `apps/web` | `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` |
| `api` | `apps/api` | `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` |
| `python-engine` | `services/python-engine` | `pip install -r requirements.txt`, `pytest -v`, `python scripts/benchmark.py` |
| `security` | Repo-wide | Verifies no `.env` files are tracked in Git; runs advisory `npm audit --audit-level=high` (`continue-on-error: true` for transitive dev dependencies) |
| `docker` | `infra/` & services | Validates `docker-compose.yml` + `docker-compose.prod.yml` configs and builds `web`, `api`, and `engine` images |

## 2. Approval-Controlled Release (`.github/workflows/release.yml`)

Triggered on semantic version tags (`v*.*.*`) or manual `workflow_dispatch` targeting `staging` or `production`:
1. **`verify-suite`**: Re-runs full lint, typecheck, unit/integration tests, and production builds across all 3 services.
2. **`release`**: Gated by GitHub Environment protection rules (`staging` or `production` required reviewers). Builds and tags GHCR container images (`insurecore-web`, `insurecore-api`, `insurecore-engine`). Image push is gated by repository variable `ENABLE_GHCR_PUSH=true` (defaults to safe dry-run build).

## 3. Required GitHub Configuration

- **Environments**: Create `staging` and `production` environments in GitHub Settings → Environments with required reviewers on `production`.
- **Variables / Secrets**: `GITHUB_TOKEN` (automatic) for GHCR login; optional `ENABLE_GHCR_PUSH=true` repository variable to enable registry pushes.
