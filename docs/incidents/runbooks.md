# InsureCore Incident Response Runbooks

Operational runbooks for reproducing, isolating, remediating, and preventing the 5 critical insurance platform incident scenarios.

---

## INC-01: Duplicate Settlement Payout Attempt

- **Symptom Detection**: Alert on `409 Conflict` (`DUPLICATE_SETTLEMENT` or `IDEMPOTENCY_KEY_CONFLICT`) in `insurecore_http_requests_total`, or finance reconciliation warning of repeated payout requests for the same `claimId`.
- **Inspection Steps**:
  1. Correlate via `X-Request-Id` in `audit_logs` (`SELECT * FROM audit_logs WHERE entity_type = 'settlement' ORDER BY timestamp DESC;`).
  2. Verify `payments` table (`SELECT id, claim_id, amount, idempotency_key, paid_at FROM payments WHERE claim_id = '<claimId>';`).
- **Root-Cause Isolation**: Determine whether a client retried a timed-out request with the same `Idempotency-Key` (safe replay) or a second operator/job issued a new key for an already-`settled` claim.
- **Remediation**: No ledger reversal needed—`ClaimService.settleClaim` + `UNIQUE (claim_id)` / `UNIQUE (idempotency_key)` on `payments` block double disbursement. Communicate existing settlement ID to finance operations.
- **Prevention**: Mandatory `Idempotency-Key` header, per-claim lock (`withClaimLock`), `SELECT ... FOR UPDATE`, and database `UNIQUE` constraints (`apps/api/db/migrations/001_initial_schema.sql`).

---

## INC-02: Incorrect Premium Calculation

- **Symptom Detection**: Quote premium mismatch reported by agent/underwriter or discrepancy between `apps/web` preview and `services/python-engine` rating output.
- **Inspection Steps**:
  1. Check `rule_version` pinned on the quote/rating response (`GET /api/v1/rules`).
  2. Reproduce the exact input against `POST /api/v1/rating/quote` and inspect `base_premium`, `risk_adjustment`, `deductible_discount`, and `taxes_and_fees`.
- **Root-Cause Isolation**: Verify whether the caller passed an unintended `risk_region`/`profile_tier` or used an outdated rule version.
- **Remediation**: Re-quote using the authoritative `rule_version` (`2026.1.0`) and run `pytest -v` (`test_quote_rating_exact_decimal_rounding_across_products` in `services/python-engine/tests/test_engine.py`).
- **Prevention**: All monetary math uses `decimal.Decimal` (`ROUND_HALF_UP` to `0.01`), explicit `rule_version` pinning, and CODEOWNERS review on `rules.py` and `engine.py`.

---

## INC-03: Missing Evidence on Claim Review

- **Symptom Detection**: Claims officer or policyholder reports a claim stuck in `completeness_check` or receiving `422 CLAIM_INCOMPLETE`.
- **Inspection Steps**:
  1. Inspect `claim_documents` (`SELECT * FROM claim_documents WHERE claim_id = '<claimId>';`).
  2. Review `missingItems` returned by `POST /api/v1/claims/:id/completeness-check`.
- **Root-Cause Isolation**: Claim was submitted without required supporting evidence (`claim.evidence.length === 0`) or with an invalid policy date/status.
- **Remediation**: Upload valid evidence (`application/pdf`, `image/jpeg`, `image/png`, `text/csv`) via `POST /api/v1/claims/:id/evidence`, then re-run `POST /api/v1/claims/:id/completeness-check` to advance to `under_review`.
- **Prevention**: `evaluateClaimCompleteness` (`apps/api/src/modules/claims/workflow.ts`) blocks advancement until all required items are verified.

---

## INC-04: Unauthorized Document Access

- **Symptom Detection**: Spike in `insurecore_auth_denials_total{status="401"}` or `insurecore_auth_denials_total{status="403"}` in `/metrics`, or `outcome = 'denied'` entries in `audit_logs`.
- **Inspection Steps**:
  1. Query `GET /api/v1/audit-logs` (as `administrator`) filtering for `outcome = 'denied'` and `entityType = 'claim_document'`.
  2. Correlate `actorUserId`, `actorRole`, and `[requestId=...]` to identify the caller.
- **Root-Cause Isolation**: Confirm whether a `policyholder` attempted cross-user access, an `agent` probed restricted claim evidence, or a caller used an expired/missing JWT cookie.
- **Remediation**: Verify no document metadata was returned (`403 Forbidden`); if anomalous probing continues, revoke active refresh tokens for the offending `actorUserId`.
- **Prevention**: Server-side ownership checks in `ClaimService.getClaimEvidence`, role allowlists, and `isSafeFilename` path-traversal validation.

---

## INC-05: Failed Claim Workflow / Illegal Transition

- **Symptom Detection**: `409 Conflict` (`INVALID_CLAIM_TRANSITION` or `DUPLICATE_CLAIM_APPROVAL`) returned on `/assessment`, `/appeals`, or `/settlements`.
- **Inspection Steps**:
  1. Inspect current `claims.status` and `claim_decisions` history for the `claimId`.
  2. Check `audit_logs` for the sequence of transitions (`submitted` → `under_review` → `approved`/`rejected` → `appealed` → `settled`).
- **Root-Cause Isolation**: Caller attempted an out-of-order transition (e.g., `submitted` → `settled`, `rejected` → `settled`) or concurrent/duplicate approval.
- **Remediation**: Guide the operator through the valid state machine path (`docs/claims-workflow.md`): complete evidence check before review, appeal a `rejected` claim before re-assessment, and approve before settlement.
- **Prevention**: `assertTransitionAllowed` state machine guard, `withClaimLock` concurrency mutex, and `uq_claim_single_approval` partial unique index.
