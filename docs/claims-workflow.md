# InsureCore Claims Workflow Engine

## State Machine Diagram

```mermaid
stateDiagram-v2
    [*] --> submitted
    submitted --> completeness_check: Missing policy/evidence items
    submitted --> under_review: Completeness verified
    completeness_check --> under_review: Evidence & checks passed
    under_review --> completeness_check: Request more evidence
    under_review --> approved: Claims Officer approves
    under_review --> rejected: Claims Officer rejects
    rejected --> appealed: Policyholder appeals (max 1)
    appealed --> under_review: Appeal overturned for re-review
    appealed --> approved: Appeal approved directly
    appealed --> rejected: Appeal upheld
    approved --> settled: Finance Officer releases payout
    settled --> [*]
```

## Transition & Concurrency Rules

- **Explicit Transition Guard** (`apps/api/src/modules/claims/workflow.ts`): Every state transition is validated by `assertTransitionAllowed(from, to)`. Illegal transitions (such as `submitted -> settled`, `rejected -> settled`, or `settled -> approved`) return `409 Conflict` (`INVALID_CLAIM_TRANSITION`).
- **Completeness Verification**: `POST /api/v1/claims/:id/completeness-check` validates active policy status, incident date within policy effective/expiry bounds, incident description, claimed amount, and supporting evidence before advancing to `under_review`. Incomplete claims return `422 Unprocessable Entity` (`CLAIM_INCOMPLETE`) with `missingItems`.
- **Single-Approval & Single-Payout Invariant**:
  - `ClaimService.assessClaim` and PostgreSQL partial unique index `uq_claim_single_approval` guarantee a claim cannot be approved twice.
  - `ClaimService.settleClaim` requires an `Idempotency-Key` header: replaying the same key returns the original settlement idempotently, while a different key or a second payout attempt on a `settled` claim returns `409 Conflict`.
  - `PostgresInsuranceRepository.saveClaim` locks the claim row with `SELECT ... FOR UPDATE` inside a transaction (`BEGIN`/`COMMIT`/`ROLLBACK`).
- **Audit Trail**: Every state transition and assignment writes an immutable `audit_logs` record containing actor ID, role, `X-Request-Id`, and transition summary.
