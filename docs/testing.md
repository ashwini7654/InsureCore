# InsureCore Testing Strategy & Regression Matrix

## 1. Test Pyramid & Commands

| Layer | Location | Command |
| :--- | :--- | :--- |
| Frontend Unit & Component | `apps/web/src/**/__tests__/*.test.tsx` | `cd apps/web && npm test` |
| Backend API Integration | `apps/api/src/__tests__/api.integration.test.ts` | `cd apps/api && npm test` |
| PostgreSQL Schema & Constraints | `apps/api/src/__tests__/database.test.ts` | `cd apps/api && npm test` |
| Security, RBAC & Audit | `apps/api/src/__tests__/security.test.ts` | `cd apps/api && npm test` |
| Claims Workflow State Machine | `apps/api/src/__tests__/claims-workflow.test.ts` | `cd apps/api && npm test` |
| Sandbox Integrations & Webhooks | `apps/api/src/__tests__/integrations.test.ts` | `cd apps/api && npm test` |
| Claims & Policy Edge-Case Suite | `apps/api/tests/edge-cases.test.ts` | `cd apps/api && npm test` |
| Python Rating & Analytics (`pytest`) | `services/python-engine/tests/*.py` | `cd services/python-engine && pytest -v` |

## 2. Critical Edge-Case Coverage Matrix

| Edge Case | Test File | Expected Status / Code |
| :--- | :--- | :--- |
| Incident before `effectiveDate` or after `expiryDate` | `apps/api/tests/edge-cases.test.ts`, `services/python-engine/tests/test_engine.py` | `422 INCIDENT_OUTSIDE_POLICY_PERIOD` / `eligible: false` |
| Claim on exact `effectiveDate` / `expiryDate` | `apps/api/tests/edge-cases.test.ts`, `services/python-engine/tests/test_engine.py` | `201 Created` / `eligible: true` |
| Claim exceeding `coverageAmount` | `apps/api/tests/edge-cases.test.ts`, `services/python-engine/tests/test_engine.py` | `422 COVERAGE_LIMIT_EXCEEDED` / capped |
| Duplicate claim fingerprint | `apps/api/tests/edge-cases.test.ts` | `409 DUPLICATE_CLAIM` |
| Concurrent approvals (`Promise.all`) | `apps/api/tests/edge-cases.test.ts` | One `200`, one `409 DUPLICATE_CLAIM_APPROVAL` |
| Payout replay (`Idempotency-Key`) | `apps/api/tests/edge-cases.test.ts` | Both `201` with identical settlement ID |
| Second payout with new key | `apps/api/tests/edge-cases.test.ts` | `409 DUPLICATE_SETTLEMENT` |
| Cross-user / agent document access | `apps/api/tests/edge-cases.test.ts`, `apps/api/src/__tests__/security.test.ts` | `401` / `403 FORBIDDEN` |
| Path-traversal filename | `apps/api/tests/edge-cases.test.ts` | `400 VALIDATION_ERROR` |
