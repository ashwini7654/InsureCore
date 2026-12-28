# InsureCore Python Premium & Eligibility Engine (`services/python-engine`)

Deterministic FastAPI microservice for insurance premium rating, policy date/peril eligibility, and claim payout calculation using `decimal.Decimal` (`ROUND_HALF_UP`).

## Setup & Run

```bash
cd services/python-engine
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

## Endpoints

- `GET /health` & `GET /ready` — Liveness and readiness probes (includes active `rule_version`)
- `GET /api/v1/rules` — Lists active rule version (`2026.1.0`) and product rating parameters
- `POST /api/v1/rating/quote` — Calculates itemized `Decimal` premium breakdown
- `POST /api/v1/eligibility/policy` — Evaluates policy status, effective date bounds, and excluded perils
- `POST /api/v1/rating/claim` — Calculates eligible claim payout after deductible and coverage limit cap
- `GET /api/v1/analytics/claims/summary` — Advisory claim volumes & turnaround metrics (supports `product_code`, `region`, `status` filters)
- `GET /api/v1/analytics/claims/anomalies` — Advisory anomaly indicators for human review (supports `min_score`)
- `GET /api/v1/analytics/risk-report` — Advisory loss ratio, approval/rejection rates, and exposure grouped by product/region
- `POST /api/v1/analytics/claims/evaluate` — Evaluates a custom synthetic claims dataset and returns summary, anomalies, and risk report

## Tests & Benchmark

```bash
pytest
python scripts/benchmark.py
```

### Observed Benchmark & Sample Output

```text
Executed 4000 Decimal calculations (2000 quotes + 2000 claims) in 25.55 ms (156,551 ops/sec)
```

Sample `POST /api/v1/rating/quote` response:
```json
{
  "rule_version": "2026.1.0",
  "product_code": "AUTO-COMP-2026",
  "base_premium": "1182.50",
  "profile_adjusted_premium": "1182.50",
  "risk_adjustment": "141.90",
  "coverage_limit_loading": "0.00",
  "deductible_discount": "180.00",
  "taxes_and_fees": "68.66",
  "total_annual_premium": "1213.06",
  "monthly_installment": "101.09"
}
```

## Design Notes

- **Zero Floating-Point Money Math**: All rates, loadings, deductibles, taxes, and payouts use `decimal.Decimal` quantized to `0.01` with `ROUND_HALF_UP`.
- **Explicit Rule Versioning**: Every response includes `rule_version` (`2026.1.0`) so quotes and claim calculations are reproducible across rule updates.
- **No Uncontrolled Exceptions**: Domain validation errors return `400`/`422`; unexpected errors return a sanitized `500` without stack traces.
- **Advisory-Only Analytics**: All analytics responses include `advisory_only: true` and `recommended_action: "human_review_required"` on anomaly flags. Analytics metrics inform underwriters and claims officers without automatically approving, rejecting, or settling any policy or claim.
