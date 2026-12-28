# InsureCore PostgreSQL Database Architecture

PostgreSQL serves as the system of record for users, sessions, products, quotes, policies, claims, evidence metadata, decisions, settlements, and immutable audit history.

## Query Layer Justification

InsureCore uses **`pg` (`node-postgres`) with versioned SQL migrations** (`apps/api/db/migrations/`) behind the `InsuranceRepository` interface (`apps/api/src/repositories/store.ts`):
- **Explicit SQL Control**: Allows direct use of PostgreSQL partial unique indexes (`uq_claim_single_approval`), `CHECK` constraints (`end_date > start_date`), and PL/pgSQL immutability triggers (`trg_audit_logs_immutable`) without ORM abstraction leaks.
- **Explicit Transaction Boundaries**: Multi-step operations (policy issuance, claim assessment, settlement payout) run inside explicit `BEGIN` / `COMMIT` / `ROLLBACK` blocks.
- **Clean Swappability**: Services and controllers depend only on `InsuranceRepository`, allowing `PostgresInsuranceRepository` and `InMemoryInsuranceRepository` to share identical contracts.

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : has
    users ||--o{ policies : holds
    users ||--o{ quotes : creates
    products ||--o{ coverages : defines
    products ||--o{ quotes : prices
    products ||--o{ policies : governs
    quotes ||--|| premiums : calculates
    quotes ||--o| policies : binds_to
    policies ||--o{ endorsements : modified_by
    policies ||--o{ policy_renewals : renewed_by
    policies ||--o{ claims : covers
    claims ||--o{ claim_documents : backed_by
    claims ||--o{ claim_decisions : adjudicated_by
    claims ||--o| payments : settled_by
```

## Integrity & Concurrency Controls

- **No Duplicate Claim Approvals**: `uq_claim_single_approval` is a partial unique index on `claim_decisions (claim_id) WHERE decision = 'approved'`. Concurrent approval attempts fail at the database level (`23505` -> `409 Conflict`).
- **No Duplicate Settlement Payouts**: `payments` enforces `UNIQUE (claim_id)` and `UNIQUE (idempotency_key)`. Replaying the same `Idempotency-Key` returns the existing settlement; a different key on an already-settled claim is rejected with `409 Conflict`.
- **Date & Amount Guards**: `CHECK` constraints enforce `end_date > start_date`, positive coverage/payout amounts, and valid status enums.
- **Immutable Audit Trail**: `trg_audit_logs_immutable` (`BEFORE UPDATE OR DELETE`) raises an exception on any attempt to modify or delete `audit_logs` rows.

## Migrations & Seeds

From `apps/api`:
```bash
# Set DATABASE_URL in apps/api/.env first
npm run db:migrate
npm run db:seed
```
