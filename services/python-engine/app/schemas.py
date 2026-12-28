from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, model_validator


RiskRegion = Literal["low", "moderate", "elevated"]
ProfileTier = Literal["standard", "preferred", "high_risk"]
PolicyStatus = Literal["active", "pending_renewal", "endorsed", "expired", "cancelled"]


class QuoteRatingRequest(BaseModel):
    product_code: str = Field(min_length=3, max_length=64)
    coverage_amount: Decimal = Field(gt=Decimal("0"))
    deductible: Decimal = Field(ge=Decimal("0"))
    risk_region: RiskRegion = "low"
    profile_tier: ProfileTier = "standard"
    rule_version: Optional[str] = None


class PremiumBreakdownResponse(BaseModel):
    rule_version: str
    product_code: str
    base_premium: Decimal
    profile_adjusted_premium: Decimal
    risk_adjustment: Decimal
    coverage_limit_loading: Decimal
    deductible_discount: Decimal
    taxes_and_fees: Decimal
    total_annual_premium: Decimal
    monthly_installment: Decimal


class PolicyEligibilityRequest(BaseModel):
    product_code: str = Field(min_length=3, max_length=64)
    policy_status: PolicyStatus
    effective_date: date
    expiry_date: date
    incident_date: date
    peril: str = Field(min_length=2, max_length=80)
    coverage_limit: Decimal = Field(gt=Decimal("0"))
    claimed_amount: Decimal = Field(gt=Decimal("0"))
    rule_version: Optional[str] = None

    @model_validator(mode="after")
    def validate_policy_dates(self) -> "PolicyEligibilityRequest":
        if self.expiry_date <= self.effective_date:
            raise ValueError("expiry_date must be strictly after effective_date.")
        return self


class PolicyEligibilityResponse(BaseModel):
    rule_version: str
    eligible: bool
    reasons: List[str]


class ClaimRatingRequest(BaseModel):
    product_code: str = Field(min_length=3, max_length=64)
    policy_status: PolicyStatus
    effective_date: date
    expiry_date: date
    incident_date: date
    peril: str = Field(min_length=2, max_length=80)
    coverage_limit: Decimal = Field(gt=Decimal("0"))
    deductible: Decimal = Field(ge=Decimal("0"))
    claimed_amount: Decimal = Field(gt=Decimal("0"))
    rule_version: Optional[str] = None

    @model_validator(mode="after")
    def validate_policy_dates(self) -> "ClaimRatingRequest":
        if self.expiry_date <= self.effective_date:
            raise ValueError("expiry_date must be strictly after effective_date.")
        return self


class ClaimRatingResponse(BaseModel):
    rule_version: str
    eligible: bool
    reasons: List[str]
    claimed_amount: Decimal
    deductible_applied: Decimal
    capped_at_limit: bool
    payable_amount: Decimal
