---
name: Rating or Eligibility Rule Change
about: Propose a traceable change to premium rating, deductible, or eligibility rules
title: "[RULE CHANGE] "
labels: rule-change, actuarial-review
---

## Business & Actuarial Justification
Why is this rating or eligibility rule change required?

## Proposed Rule Version Bump
- Current `rule_version`: e.g., `2026.1.0`
- Proposed `rule_version`: e.g., `2026.2.0`
- Affected product codes (`AUTO-COMP-2026`, `PROP-COMM-2026`, `CYBER-PRO-2026`, `HLTH-EXEC-2026`):

## Impact & Verification Plan
- [ ] Unit tests covering exact `Decimal` calculations (`ROUND_HALF_UP`)
- [ ] Boundary tests for effective dates, deductibles, and coverage limits
- [ ] Benchmark script (`scripts/benchmark.py`) verified
- [ ] Historical rule version retained in `RULE_SETS` for quote/claim reproducibility
