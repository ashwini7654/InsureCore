from __future__ import annotations

import json
import sys
import time
from datetime import date
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.engine import calculate_claim_payout, calculate_quote_premium
from app.schemas import ClaimRatingRequest, QuoteRatingRequest


def main() -> None:
    iterations = 2000
    quote_req = QuoteRatingRequest(
        product_code="AUTO-COMP-2026",
        coverage_amount=Decimal("55000.00"),
        deductible=Decimal("1000.00"),
        risk_region="moderate",
        profile_tier="standard",
    )
    claim_req = ClaimRatingRequest(
        product_code="PROP-COMM-2026",
        policy_status="active",
        effective_date=date(2026, 1, 1),
        expiry_date=date(2026, 12, 31),
        incident_date=date(2026, 6, 15),
        peril="water_damage",
        coverage_limit=Decimal("500000.00"),
        deductible=Decimal("2500.00"),
        claimed_amount=Decimal("28400.00"),
    )

    start = time.perf_counter()
    last_quote = None
    last_claim = None
    for _ in range(iterations):
        last_quote = calculate_quote_premium(quote_req)
        last_claim = calculate_claim_payout(claim_req)
    elapsed = time.perf_counter() - start

    total_ops = iterations * 2
    ops_per_sec = total_ops / elapsed if elapsed > 0 else 0

    print(f"Executed {total_ops} Decimal calculations ({iterations} quotes + {iterations} claims) in {elapsed * 1000:.2f} ms ({ops_per_sec:,.0f} ops/sec)")
    print("\nSample Quote Output:")
    print(json.dumps(last_quote.model_dump(mode="json"), indent=2))
    print("\nSample Claim Output:")
    print(json.dumps(last_claim.model_dump(mode="json"), indent=2))


if __name__ == "__main__":
    main()
