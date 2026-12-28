# InsureCore Web Frontend (`apps/web`)

Next.js App Router frontend for the **InsureCore** digital insurance policy, underwriting, and claims management platform.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS
- **Data & State**: TanStack Query (`@tanstack/react-query`)
- **Validation**: Zod (`src/lib/schemas.ts`)
- **Testing**: Vitest + React Testing Library

## Setup & Environment

1. Install dependencies from `apps/web`:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Environment variables:
   - `NEXT_PUBLIC_API_URL`: Core Express API base URL (default: `http://localhost:4000/api/v1`)
   - `NEXT_PUBLIC_ANALYTICS_URL`: FastAPI analytics service URL (default: `http://localhost:8000/api/v1`)
   - `NEXT_PUBLIC_APP_ENV`: Runtime environment label (`development`, `staging`, `production`)

## Available Scripts

- `npm run dev` — Start local development server (`http://localhost:3000`)
- `npm run build` — Build production bundle
- `npm run start` — Serve production build
- `npm run lint` — Run ESLint (`next/core-web-vitals` & `next/typescript`)
- `npm run typecheck` — Run TypeScript compiler check (`tsc --noEmit`)
- `npm test` — Run Vitest + React Testing Library test suite

## Implemented Routes & Portals

- `/` — Public InsureCore landing page (product catalog, platform overview, portal navigation)
- `/login` & `/signup` — Role-aware authentication forms with Zod validation connected to `/api/v1/auth/login` and `/api/v1/auth/signup`
- `/portal/policyholder` — Policy overview, quote request shortcut, claim submission with evidence upload, and decision tracker
- `/portal/agent` — Customer quote builder with live itemized premium breakdown preview
- `/portal/underwriter` — Underwriting queue with risk indicators and approve/decline actions
- `/portal/claims` — Claims queue, evidence viewer, Claims Officer adjudication, and Finance Officer settlement release
- `/portal/admin` — Executive KPIs, product distribution summary, and security audit trail

## Design Notes

- **Security & Safe Errors**: All form inputs are validated client-side with Zod before submission, and `formatSafeError` (`src/lib/safe-error.ts`) prevents stack traces, file paths, or secret identifiers from rendering in UI alerts.
- **Role Boundaries**: `RoleGuard` (`src/components/RoleGuard.tsx`) enforces client-side route/view boundaries for staff and policyholder portals, complementing server-side authorization when connected to `apps/api`.
- **Standalone Synthetic Mode**: Until `NEXT_PUBLIC_USE_API=true` is enabled with a running backend, `src/lib/api-client.ts` operates against an in-memory synthetic store so all workflows can be demonstrated and tested deterministically.
