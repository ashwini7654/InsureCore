# InsureCore Git Change Governance & Release Policy

## 1. Branch Protection Rules (`main`)

All changes to `main` must follow pull-request governance:
- **Pull Request Required**: Direct pushes to `main` are prohibited; all work occurs on scoped feature/fix/chore branches (`feat/*`, `fix/*`, `chore/*`).
- **Required Approvals**: At least 1 CODEOWNERS approval for changes touching rating rules, database migrations, claims state machine, security middleware, or CI/CD.
- **Required Status Checks**: CI checks (`apps/web` lint/typecheck/test/build, `apps/api` lint/typecheck/test/build, `services/python-engine` pytest, and security/dependency scans) must pass before merge.
- **History & Force-Push Policy**: Force pushes and branch deletions on `main` are disabled. Feature branches are integrated via `--no-ff` merge commits or squash merges referencing the linked issue ID.

## 2. Rating & Eligibility Rule Versioning Policy

- All rating parameters live in `services/python-engine/app/rules.py` under explicit versioned `RULE_SETS` keys (e.g., `"2026.1.0"`).
- Any change to base rates, loadings, risk-region factors, profile multipliers, or excluded perils **must**:
  1. Reference a `[RULE CHANGE]` issue.
  2. Bump `ACTIVE_RULE_VERSION` using semantic versioning (`MAJOR.MINOR.PATCH`).
  3. Retain prior rule-set entries in `RULE_SETS` so historical quotes and claims remain deterministically reproducible.

## 3. Database Migration Review Policy

- Applied migrations in `apps/api/db/migrations/` are **immutable**—never edit an already-applied migration file.
- Schema changes require a new monotonically numbered SQL migration (`003_...sql`) following expand-and-contract safety (nullable/defaulted additions before removing legacy columns).
- Every migration PR must verify `CHECK` constraints, foreign keys, unique guards, and transaction boundaries.

## 4. Release Tagging & Changelog Strategy

- Releases follow Semantic Versioning (`vMAJOR.MINOR.PATCH`, e.g., `v1.0.0`).
- Annotated tags are created on `main` after staging verification:
  ```bash
  git tag -a v1.0.0 -m "Release v1.0.0"
  git push origin v1.0.0
  ```
- Every release updates `CHANGELOG.md` following the [Keep a Changelog](https://keepachangelog.com/) format.
