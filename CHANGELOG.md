# Changelog

All notable changes to **InsureCore** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Frontend (`apps/web`)**: Public landing page, role-aware `/login` and `/signup`, and protected portals for Policyholders, Agents, Underwriters, Claims/Finance Officers, and Administrators.
- **Core Backend API (`apps/api`)**: Express TypeScript REST API with cookie-based JWT auth, quotes, policies, endorsements, renewals, claims, appeals, and idempotent settlements.
- **Database Layer (`apps/api/db`)**: PostgreSQL schema migrations, synthetic seeds, `PostgresInsuranceRepository`, `CHECK` constraints, partial unique approval guard, and immutable `audit_logs` trigger.
- **Access Security**: Record-level ownership enforcement, document MIME/filename validation, sensitive field redaction, and security audit logging.
- **Python Rating & Analytics Engine (`services/python-engine`)**: FastAPI `Decimal` rating/eligibility engine (`rule_version: 2026.1.0`) and advisory-only claims analytics endpoints.
- **Claims Workflow Engine**: Deterministic claims state machine (`submitted` → `completeness_check` → `under_review` → `approved`/`rejected` → `appealed` → `settled`) with atomic transitions and `Idempotency-Key` payout guards.
- **Integrations**: Sandbox/mock adapters for payments (timeout + bounded retry), object storage (signed URLs), identity verification, notifications, and HMAC-SHA256 webhook verification.
- **Docker Stack (`infra/`)**: Multi-stage Dockerfiles, non-root runtime users, `docker-compose.yml`, and production hardening overlay `docker-compose.prod.yml`.
- **Governance (`.github/`, `docs/governance.md`)**: `CODEOWNERS`, PR/issue templates, branch protection, rule-versioning, and migration review policies.
