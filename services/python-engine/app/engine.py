from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import List

from app.rules import (
    MINIMUM_ANNUAL_PREMIUM,
    PROFILE_MULTIPLIERS,
    RISK_REGION_FACTORS,
    TAX_RATE,
    get_rule_set,
)
from app.schemas import (
    ClaimRatingRequest,
    ClaimRatingResponse,
    PolicyEligibilityRequest,
    PolicyEligibilityResponse,
    PremiumBreakdownResponse,
    QuoteRatingRequest,
)

CENT = Decimal("0.01")
HUNDRED = Decimal("100")
TWELVE = Decimal("12")
ZERO = Decimal("0.00")


def q2(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def calculate_quote_premium(req: QuoteRatingRequest) -> PremiumBreakdownResponse:
    version, rules = get_rule_set(req.rule_version)
    rule = rules.get(req.product_code)
    if rule is None:
        raise ValueError(f"Unknown product_code '{req.product_code}'.")

    if req.coverage_amount < rule.min_coverage or req.coverage_amount > rule.max_coverage:
        raise ValueError(
            f"coverage_amount for {rule.product_code} must be between "
            f"{rule.min_coverage} and {rule.max_coverage}."
        )

    base_premium = q2((req.coverage_amount * rule.base_rate_percent) / HUNDRED)
    profile_multiplier = PROFILE_MULTIPLIERS[req.profile_tier]
    profile_adjusted_premium = q2(base_premium * profile_multiplier)

    region_factor = RISK_REGION_FACTORS[req.risk_region]
    risk_adjustment = q2(profile_adjusted_premium * region_factor)

    coverage_limit_loading = (
        q2(profile_adjusted_premium * rule.high_limit_loading_rate)
        if req.coverage_amount > rule.high_limit_threshold
        else ZERO
    )

    max_discount = q2(profile_adjusted_premium * Decimal("0.20"))
    raw_discount = q2(req.deductible * Decimal("0.18"))
    deductible_discount = min(max_discount, raw_discount)

    subtotal = profile_adjusted_premium + risk_adjustment + coverage_limit_loading - deductible_discount
    if subtotal < MINIMUM_ANNUAL_PREMIUM:
        subtotal = MINIMUM_ANNUAL_PREMIUM

    taxes_and_fees = q2(subtotal * TAX_RATE)
    total_annual_premium = q2(subtotal + taxes_and_fees)
    monthly_installment = q2(total_annual_premium / TWELVE)

    return PremiumBreakdownResponse(
        rule_version=version,
        product_code=rule.product_code,
        base_premium=base_premium,
        profile_adjusted_premium=profile_adjusted_premium,
        risk_adjustment=risk_adjustment,
        coverage_limit_loading=coverage_limit_loading,
        deductible_discount=deductible_discount,
        taxes_and_fees=taxes_and_fees,
        total_annual_premium=total_annual_premium,
        monthly_installment=monthly_installment,
    )


def check_policy_eligibility(req: PolicyEligibilityRequest) -> PolicyEligibilityResponse:
    version, rules = get_rule_set(req.rule_version)
    rule = rules.get(req.product_code)
    if rule is None:
        raise ValueError(f"Unknown product_code '{req.product_code}'.")

    reasons: List[str] = []

    if req.policy_status != "active":
        reasons.append(f"Policy status '{req.policy_status}' is not eligible for claims; must be 'active'.")

    if req.incident_date < req.effective_date or req.incident_date > req.expiry_date:
        reasons.append(
            f"Incident date {req.incident_date.isoformat()} falls outside policy period "
            f"[{req.effective_date.isoformat()}, {req.expiry_date.isoformat()}]."
        )

    normalized_peril = req.peril.strip().lower().replace(" ", "_")
    if normalized_peril in rule.excluded_perils:
        reasons.append(f"Peril '{req.peril}' is excluded under {rule.product_code}.")

    return PolicyEligibilityResponse(
        rule_version=version,
        eligible=len(reasons) == 0,
        reasons=reasons,
    )


def calculate_claim_payout(req: ClaimRatingRequest) -> ClaimRatingResponse:
    eligibility = check_policy_eligibility(
        PolicyEligibilityRequest(
            product_code=req.product_code,
            policy_status=req.policy_status,
            effective_date=req.effective_date,
            expiry_date=req.expiry_date,
            incident_date=req.incident_date,
            peril=req.peril,
            coverage_limit=req.coverage_limit,
            claimed_amount=req.claimed_amount,
            rule_version=req.rule_version,
        )
    )

    if not eligibility.eligible:
        return ClaimRatingResponse(
            rule_version=eligibility.rule_version,
            eligible=False,
            reasons=eligibility.reasons,
            claimed_amount=q2(req.claimed_amount),
            deductible_applied=ZERO,
            capped_at_limit=False,
            payable_amount=ZERO,
        )

    claimed = q2(req.claimed_amount)
    deductible = q2(req.deductible)
    limit = q2(req.coverage_limit)

    after_deductible = claimed - deductible
    if after_deductible <= ZERO:
        return ClaimRatingResponse(
            rule_version=eligibility.rule_version,
            eligible=True,
            reasons=["Claimed amount does not exceed policy deductible; net payable is $0.00."],
            claimed_amount=claimed,
            deductible_applied=claimed,
            capped_at_limit=False,
            payable_amount=ZERO,
        )

    capped = after_deductible > limit
    payable = q2(min(after_deductible, limit))
    reasons = ["Claim eligible for payout."]
    if capped:
        reasons.append(f"Payable amount capped at policy coverage_limit of {limit}.")

    return ClaimRatingResponse(
        rule_version=eligibility.rule_version,
        eligible=True,
        reasons=reasons,
        claimed_amount=claimed,
        deductible_applied=deductible,
        capped_at_limit=capped,
        payable_amount=payable,
    )
