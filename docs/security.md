# InsureCore Access Security & Authorization Architecture

## 1. Role-Based Access Control (RBAC) Matrix

| Resource / Action | Policyholder | Agent | Underwriter | Claims Officer | Finance Officer | Administrator |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Public Products (`GET /products`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create Quote (`POST /quotes`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| View Quotes (`GET /quotes`, `/quotes/:id`) | Own Only | All | All | All | All | All |
| Underwriting Review (`POST /quotes/:id/review`) | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ |
| Issue / Renew / Endorse Policy | ❌ | ✅ | ✅ | ❌ | ❌ | ✅ |
| View Policies (`GET /policies`, `/policies/:id`) | Own Only | All | All | All | All | All |
| Submit Claim (`POST /claims`) | Own Policy | ✅ | ✅ | ✅ | ✅ | ✅ |
| View Claims (`GET /claims`, `/claims/:id`) | Own Only | All | All | All | All | All |
| Upload Claim Evidence (`POST /claims/:id/evidence`) | Own Claim | ❌ | ❌ | ✅ | ❌ | ✅ |
| View Claim Evidence (`GET /claims/:id/evidence`) | Own Claim | ❌ | ✅ | ✅ | ✅ | ✅ |
| Assess Claim (`POST /claims/:id/assessment`) | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ |
| Settle Payout (`POST /settlements`) | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| View Audit Logs (`GET /audit-logs`) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

## 2. Record-Level Ownership Rules

- Server-side ownership checks are enforced in `QuoteService`, `PolicyService`, and `ClaimService` before returning or mutating any record.
- A `policyholder` attempting to access another user's quote, policy, claim, or evidence receives `403 Forbidden`, and the denied attempt is recorded in `audit_logs` with the `X-Request-Id`.

## 3. Document & Evidence Security

- **Filename Sanitization**: `isSafeFilename` (`apps/api/src/utils/security.ts`) rejects path traversal (`..`), directory separators (`/` or `\`), null bytes, and control characters with `400 Bad Request`.
- **MIME & Size Limits**: Only `application/pdf`, `image/jpeg`, `image/png`, and `text/csv` up to `10,240 KB` are accepted.

## 4. Sensitive Field Handling & Audit Logging

- `sendSuccess` (`apps/api/src/utils/response.ts`) runs all payloads through `redactSensitiveFields` so keys matching `password`, `secret`, `token`, `hash`, `cookie`, or `authorization` are never serialized.
- `requireAuth`, `requireRole`, and ownership guards emit `denied` entries to `audit_logs` with actor ID, role, `X-Request-Id`, and timestamp.
