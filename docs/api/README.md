# InsureCore API Documentation

## Artifacts

- **[openapi.yaml](./openapi.yaml)**: OpenAPI 3.1.0 specification for the Express Core Business API (`apps/api`).
- **[insurecore.postman_collection.json](./insurecore.postman_collection.json)**: Postman v2.1 collection covering both the Express API and the FastAPI Python Rating & Analytics Engine (`services/python-engine`).
- **[insurecore.postman_environment.json](./insurecore.postman_environment.json)**: Postman environment template with safe placeholder variables.

## Importing into Swagger UI / Postman / Insomnia

1. **Swagger UI / Redoc**: Open `docs/api/openapi.yaml` directly in [Swagger Editor](https://editor.swagger.io/) or serve locally with `npx @redocly/cli preview-docs docs/api/openapi.yaml`.
2. **Postman / Insomnia**: Import `docs/api/insurecore.postman_collection.json` and `docs/api/insurecore.postman_environment.json`, then select the **InsureCore Local Sandbox** environment.

## Authentication Cookie Flow

- Calling `POST /api/v1/auth/signup` or `POST /api/v1/auth/login` sets `httpOnly`, `SameSite=Lax` cookies (`insurecore_access_token` and `insurecore_refresh_token`).
- Postman and browsers automatically store and send these cookies on subsequent requests. `GET /api/v1/auth/me` verifies the active session, and `POST /api/v1/auth/logout` revokes the refresh token and clears cookies.

## `Idempotency-Key` Usage (`POST /api/v1/settlements`)

- Every settlement payout request **must** include an `Idempotency-Key` header (e.g., a UUID per payout attempt).
- Replaying the same `Idempotency-Key` for the same `claimId` returns the original settlement (`201`) without double-paying.
- Sending a different `Idempotency-Key` for an already-settled claim returns `409 Conflict` (`DUPLICATE_SETTLEMENT`).

## Webhook HMAC-SHA256 Signature Calculation

`POST /api/v1/webhooks/payments` and `POST /api/v1/webhooks/kyc` require `X-Webhook-Signature: t=<unix_ts>,v1=<hex_hmac_sha256>`, where the HMAC-SHA256 is computed over `${unix_ts}.${raw_json_body}` using `WEBHOOK_SECRET`. Signatures older than 300 seconds or failing `crypto.timingSafeEqual` return `401 Unauthorized`.
