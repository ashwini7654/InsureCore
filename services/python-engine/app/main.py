from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from app.engine import (
    calculate_claim_payout,
    calculate_quote_premium,
    check_policy_eligibility,
)
from app.rules import ACTIVE_RULE_VERSION, PRODUCT_RULES_2026_1_0
from app.schemas import (
    ClaimRatingRequest,
    ClaimRatingResponse,
    PolicyEligibilityRequest,
    PolicyEligibilityResponse,
    PremiumBreakdownResponse,
    QuoteRatingRequest,
)

app = FastAPI(
    title="InsureCore Python Premium & Eligibility Engine",
    version=ACTIVE_RULE_VERSION,
    description="Deterministic Decimal-based rating, eligibility, and claim payout service.",
)


@app.exception_handler(Exception)
async def safe_unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal rating engine error occurred."},
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "insurecore-python-engine"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {
        "status": "ready",
        "service": "insurecore-python-engine",
        "rule_version": ACTIVE_RULE_VERSION,
    }


@app.get("/api/v1/rules")
def list_rules() -> dict[str, object]:
    return {
        "active_rule_version": ACTIVE_RULE_VERSION,
        "products": [
            {
                "product_code": r.product_code,
                "product_name": r.product_name,
                "category": r.category,
                "base_rate_percent": str(r.base_rate_percent),
                "min_coverage": str(r.min_coverage),
                "max_coverage": str(r.max_coverage),
                "default_deductible": str(r.default_deductible),
                "excluded_perils": sorted(r.excluded_perils),
            }
            for r in PRODUCT_RULES_2026_1_0.values()
        ],
    }


@app.post("/api/v1/rating/quote", response_model=PremiumBreakdownResponse)
def rate_quote(payload: QuoteRatingRequest) -> PremiumBreakdownResponse:
    try:
        return calculate_quote_premium(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/eligibility/policy", response_model=PolicyEligibilityResponse)
def evaluate_policy_eligibility(
    payload: PolicyEligibilityRequest,
) -> PolicyEligibilityResponse:
    try:
        return check_policy_eligibility(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/rating/claim", response_model=ClaimRatingResponse)
def rate_claim(payload: ClaimRatingRequest) -> ClaimRatingResponse:
    try:
        return calculate_claim_payout(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
