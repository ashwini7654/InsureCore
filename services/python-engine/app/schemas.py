from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field, model_validator


RiskRegion = Literal["low", "moderate", "elevated"]
ProfileTier = Literal["standard", "preferred", "high_risk"]
PolicyStatus = Literal["active", "pending_renewal", "endorsed", "expired", "cancelled"]
ClaimStatus = Literal["submitted", "under_review", "approved", "rejected", "settled"]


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


class SyntheticClaimRecord(BaseModel):
    claim_id: str = Field(min_length=2, max_length=64)
    policy_id: str = Field(min_length=2, max_length=64)
    product_code: str = Field(min_length=3, max_length=64)
    region: RiskRegion
    status: ClaimStatus
    policy_effective_date: date
    incident_date: date
    submitted_at: datetime
    decided_at: Optional[datetime] = None
    claimed_amount: Decimal = Field(gt=Decimal("0"))
    approved_amount: Optional[Decimal] = Field(default=None, ge=Decimal("0"))
    coverage_limit: Decimal = Field(gt=Decimal("0"))
    annual_premium: Decimal = Field(gt=Decimal("0"))


class ProcessingTimeMetrics(BaseModel):
    sample_size: int
    avg_hours: Decimal
    median_hours: Decimal
    min_hours: Decimal
    max_hours: Decimal
    p90_hours: Decimal


class ClaimsSummaryResponse(BaseModel):
    advisory_only: Literal[True] = True
    total_claims: int
    volumes_by_product: Dict[str, int]
    volumes_by_status: Dict[str, int]
    volumes_by_region: Dict[str, int]
    total_claimed_amount: Decimal
    total_approved_amount: Decimal
    processing_time: ProcessingTimeMetrics


class AnomalyIndicator(BaseModel):
    claim_id: str
    policy_id: str
    product_code: str
    score: int
    reasons: List[str]
    recommended_action: Literal["human_review_required"] = "human_review_required"


class AnomaliesResponse(BaseModel):
    advisory_only: Literal[True] = True
    total_evaluated: int
    flagged_count: int
    anomalies: List[AnomalyIndicator]


class RiskReportBucket(BaseModel):
    product_code: str
    region: RiskRegion
    claim_count: int
    total_claimed: Decimal
    total_approved: Decimal
    total_premium: Decimal
    loss_ratio_percent: Decimal
    approval_rate_percent: Decimal
    rejection_rate_percent: Decimal


class RiskReportResponse(BaseModel):
    advisory_only: Literal[True] = True
    overall_loss_ratio_percent: Decimal
    approval_rate_percent: Decimal
    rejection_rate_percent: Decimal
    buckets: List[RiskReportBucket]


class ClaimsEvaluateRequest(BaseModel):
    claims: List[SyntheticClaimRecord]
    min_anomaly_score: int = Field(default=40, ge=0, le=100)


class ClaimsEvaluateResponse(BaseModel):
    advisory_only: Literal[True] = True
    summary: ClaimsSummaryResponse
    anomalies: AnomaliesResponse
    risk_report: RiskReportResponse
