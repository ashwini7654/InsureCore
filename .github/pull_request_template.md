## Summary

Describe the change and why it is needed.

- **Linked Issue:** Fixes #

## Change Classification

- [ ] Feature (`feat`)
- [ ] Bug fix (`fix`)
- [ ] Rating / Eligibility Rule change (`rules.py` / `engine.py`)
- [ ] Database Migration (`apps/api/db/migrations/`)
- [ ] Security / RBAC / Auth change
- [ ] Infrastructure / CI/CD

## Verification Checklist

- [ ] Automated tests added/updated and passing (`npm test` / `pytest`)
- [ ] Linting and typechecking pass (`npm run lint` / `npm run typecheck`)
- [ ] **Rating/Eligibility Rules:** If `rules.py` or `engine.py` changed, `ACTIVE_RULE_VERSION` was bumped and historical rule versions remain preserved
- [ ] **Database Migrations:** New migration file added (no edits to previously applied migrations), constraints/indexes verified, and rollback/expand-contract safety reviewed
- [ ] **Security & Secrets:** No secrets, tokens, or real PII committed; error messages and logs do not leak sensitive fields
