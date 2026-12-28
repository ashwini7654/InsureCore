# InsureCore Integrations Architecture (Sandbox & Mock Adapters)

All external integrations in InsureCore operate behind explicit adapter interfaces in `apps/api/src/modules/integrations/`. **All four adapters are sandboxed/mocked** so no real payments, external emails/SMS, cloud storage mutations, or real KYC checks are triggered.

## 1. Adapters Overview

| Adapter | File | Mode | Purpose & Safety Guard |
| :--- | :--- | :--- | :--- |
| **Payment Sandbox** | `payment.adapter.ts` | `sandbox` | Simulates settlement payout initiation with a `2,000 ms` timeout, bounded exponential-backoff retries (`maxRetries = 2`) on `TransientGatewayError` only, and mandatory `idempotencyKey` enforcement. |
| **Object Storage Sandbox** | `storage.adapter.ts` | `sandbox` | Stores claim evidence metadata in `STORAGE_BUCKET`, sanitizes object keys (blocks `..`, `\`, leading `/`), and issues/verifies HMAC-SHA256 signed access tokens with expiration (`timingSafeEqual`). |
| **Identity Verification Mock** | `identity.adapter.ts` | `mock` | Deterministic synthetic KYC checks (`verified`, `pending`, `failed`). |
| **Notification Sandbox** | `notification.adapter.ts` | `sandbox` | Queues claim status & settlement notifications (`email`/`sms`) with PII masking (e.g., `m***@example.com`). |

## 2. Webhook Signature Verification & Idempotency

- **Endpoints**: `POST /api/v1/webhooks/payments` and `POST /api/v1/webhooks/kyc`.
- **Signature Format**: `X-Webhook-Signature: t=<unix_timestamp>,v1=<hex_hmac_sha256>` computed over `${timestamp}.${rawBody}` using `WEBHOOK_SECRET`.
- **Verification**: Validated in `WebhookService.verifySignature` (`webhook.service.ts`) with `crypto.timingSafeEqual` and a 300-second replay-window check. Missing, tampered, or expired signatures return `401 Unauthorized`.
- **Idempotency**: `WebhookService.processIdempotentEvent` tracks `eventId` so duplicate deliveries return `200 OK` (`{ processed: false, duplicate: true }`) without double-processing.

## 3. Observability

- `GET /api/v1/integrations/status` (restricted to `administrator`) reports adapter modes and delivery/event counts without exposing secrets.
