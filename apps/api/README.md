# InsureCore Core Backend API (`apps/api`)

Modular Node.js, Express, and TypeScript REST API for **InsureCore**, providing authentication, quotes, policy lifecycle management, claims, evidence metadata, appeals, and idempotent settlements.

## Setup & Environment

1. Install dependencies from `apps/api`:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Key variables:
   - `PORT` (default `4000`)
   - `CORS_ORIGIN` (default `http://localhost:3000`)
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
   - `DATABASE_URL` (for PostgreSQL repository adapter)

## Scripts

- `npm run dev` — Start development server with `tsx watch`
- `npm run build` — Compile TypeScript to `dist/`
- `npm run start` — Run compiled server (`node dist/server.js`)
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run Vitest + Supertest integration suite

## API Endpoints

- `GET /health`, `GET /ready` — Service health and readiness probes
- `POST /api/v1/auth/signup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- `GET /api/v1/products` — Public insurance product catalog
- `POST /api/v1/quotes`, `GET /api/v1/quotes`, `GET /api/v1/quotes/:id`, `POST /api/v1/quotes/:id/review`
- `POST /api/v1/policies`, `GET /api/v1/policies`, `GET /api/v1/policies/:id`, `POST /api/v1/policies/:id/renew`, `POST /api/v1/policies/:id/endorsements`
- `POST /api/v1/claims`, `GET /api/v1/claims`, `GET /api/v1/claims/:id`, `POST /api/v1/claims/:id/evidence`, `POST /api/v1/claims/:id/assessment`
- `POST /api/v1/appeals`, `POST /api/v1/appeals/:id/review`
- `POST /api/v1/settlements` (requires `Idempotency-Key` header)

## Design Notes

- **Repository Boundary**: `InsuranceRepository` (`src/repositories/store.ts`) isolates persistence from business services so PostgreSQL can be plugged in without changing controllers or domain logic.
- **Security & Idempotency**: Passwords are hashed with `bcryptjs`; JWT access/refresh tokens are issued as `httpOnly`, `SameSite=Lax` cookies; `X-Request-Id` is attached to every response; duplicate claim approvals and duplicate settlement payouts are rejected with `409 Conflict`.
