from __future__ import annotations

import math
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Iterable, List, Optional

from app.schemas import (
    AnomaliesResponse,
    AnomalyIndicator,
    ClaimsEvaluateResponse,
    ClaimsSummaryResponse,
    ProcessingTimeMetrics,
    RiskReportBucket,
    RiskReportResponse,
    SyntheticClaimRecord,
)

CENT = Decimal("0.01")
ZERO = Decimal("0.00")
HUNDRED = Decimal("100")


def q2(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


SYNTHETIC_CLAIM_RECORDS: List[SyntheticClaimRecord] = [
    SyntheticClaimRecord(
        claim_id="CLM-2026-7001",
        policy_id="POL-2026-5001",
        product_code="AUTO-COMP-2026",
        region="low",
        status="under_review",
        policy_effective_date=date(2026, 1, 15),
        incident_date=date(2026, 3, 10),
        submitted_at=datetime(2026, 3, 11, 8, 35, tzinfo=timezone.utc),
        decided_at=None,
        claimed_amount=Decimal("3450.00"),
        approved_amount=None,
        coverage_limit=Decimal("55000.00"),
        annual_premium=Decimal("1042.00"),
    ),
    SyntheticClaimRecord(
        claim_id="CLM-2026-7002",
        policy_id="POL-2026-5003",
        product_code="PROP-COMM-2026",
        region="moderate",
        status="approved",
        policy_effective_date=date(2026, 2, 1),
        incident_date=date(2026, 2, 28),
        submitted_at=datetime(2026, 3, 1, 11, 30, tzinfo=timezone.utc),
        decided_at=datetime(2026, 3, 5, 17, 30, tzinfo=timezone.utc),
        claimed_amount=Decimal("28400.00"),
        approved_amount=Decimal("25900.00"),
        coverage_limit=Decimal("850000.00"),
        annual_premium=Decimal("13120.00"),
    ),
    SyntheticClaimRecord(
        claim_id="CLM-2026-7003",
        policy_id="POL-2026-5002",
        product_code="HLTH-EXEC-2026",
        region="low",
        status="settled",
        policy_effective_date=date(2025, 11, 1),
        incident_date=date(2026, 1, 22),
        submitted_at=datetime(2026, 1, 24, 15, 12, tzinfo=timezone.utc),
        decided_at=datetime(2026, 1, 27, 9, 12, tzinfo=timezone.utc),
        claimed_amount=Decimal("1280.00"),
        approved_amount=Decimal("780.00"),
        coverage_limit=Decimal("300000.00"),
        annual_premium=Decimal("4860.00"),
    ),
    SyntheticClaimRecord(
        claim_id="CLM-2026-7004",
        policy_id="POL-2026-5004",
        product_code="AUTO-COMP-2026",
        region="elevated",
        status="rejected",
        policy_effective_date=date(2026, 3, 1),
        incident_date=date(2026, 3, 5),
        submitted_at=datetime(2026, 3, 6, 10, 0, tzinfo=timezone.utc),
        decided_at=datetime(2026, 3, 7, 16, 0, tzinfo=timezone.utc),
        claimed_amount=Decimal("42000.00"),
        approved_amount=Decimal("0.00"),
        coverage_limit=Decimal("50000.00"),
        annual_premium=Decimal("1480.00"),
    ),
    SyntheticClaimRecord(
        claim_id="CLM-2026-7005",
        policy_id="POL-2026-5005",
        product_code="CYBER-PRO-2026",
        region="elevated",
        status="settled",
        policy_effective_date=date(2026, 1, 10),
        incident_date=date(2026, 2, 18),
        submitted_at=datetime(2026, 2, 19, 9, 0, tzinfo=timezone.utc),
        decided_at=datetime(2026, 2, 24, 9, 0, tzinfo=timezone.utc),
        claimed_amount=Decimal("95000.00"),
        approved_amount=Decimal("85000.00"),
        coverage_limit=Decimal("1000000.00"),
        annual_premium=Decimal("24500.00"),
    ),
]


def filter_claims(
    claims: Iterable[SyntheticClaimRecord],
    product_code: Optional[str] = None,
    region: Optional[str] = None,
    status: Optional[str] = None,
) -> List[SyntheticClaimRecord]:
    result: List[SyntheticClaimRecord] = []
    for c in claims:
        if product_code and c.product_code != product_code:
            continue
        if region and c.region != region:
            continue
        if status and c.status != status:
            continue
        result.append(c)
    return result


def compute_processing_time(claims: List[SyntheticClaimRecord]) -> ProcessingTimeMetrics:
    durations: List[Decimal] = []
    for c in claims:
        if c.decided_at is not None and c.decided_at >= c.submitted_at:
            hours = Decimal(str((c.decided_at - c.submitted_at).total_seconds() / 3600))
            durations.append(q2(hours))

    if not durations:
        return ProcessingTimeMetrics(
            sample_size=0,
            avg_hours=ZERO,
            median_hours=ZERO,
            min_hours=ZERO,
            max_hours=ZERO,
            p90_hours=ZERO,
        )

    sorted_d = sorted(durations)
    n = len(sorted_d)
    avg_h = q2(sum(sorted_d, ZERO) / Decimal(n))
    mid = n // 2
    if n % 2 == 1:
        median_h = sorted_d[mid]
    else:
        median_h = q2((sorted_d[mid - 1] + sorted_d[mid]) / Decimal("2"))

    p90_idx = max(0, min(n - 1, math.ceil(0.9 * n) - 1))
    return ProcessingTimeMetrics(
        sample_size=n,
        avg_hours=avg_h,
        median_hours=median_h,
        min_hours=sorted_d[0],
        max_hours=sorted_d[-1],
        p90_hours=sorted_d[p90_idx],
    )


def compute_claims_summary(claims: List[SyntheticClaimRecord]) -> ClaimsSummaryResponse:
    by_product: Dict[str, int] = defaultdict(int)
    by_status: Dict[str, int] = defaultdict(int)
    by_region: Dict[str, int] = defaultdict(int)
    total_claimed = ZERO
    total_approved = ZERO

    for c in claims:
        by_product[c.product_code] += 1
        by_status[c.status] += 1
        by_region[c.region] += 1
        total_claimed += c.claimed_amount
        if c.approved_amount is not None:
            total_approved += c.approved_amount

    return ClaimsSummaryResponse(
        total_claims=len(claims),
        volumes_by_product=dict(by_product),
        volumes_by_status=dict(by_status),
        volumes_by_region=dict(by_region),
        total_claimed_amount=q2(total_claimed),
        total_approved_amount=q2(total_approved),
        processing_time=compute_processing_time(claims),
    )


def detect_claim_anomalies(
    claims: List[SyntheticClaimRecord],
    min_score: int = 40,
) -> AnomaliesResponse:
    if not claims:
        return AnomaliesResponse(total_evaluated=0, flagged_count=0, anomalies=[])

    # Compute product-line mean claimed amount
    product_sums: Dict[str, Decimal] = defaultdict(lambda: ZERO)
    product_counts: Dict[str, int] = defaultdict(int)
    claims_by_policy: Dict[str, List[SyntheticClaimRecord]] = defaultdict(list)

    for c in claims:
        product_sums[c.product_code] += c.claimed_amount
        product_counts[c.product_code] += 1
        claims_by_policy[c.policy_id].append(c)

    product_means: Dict[str, Decimal] = {
        code: product_sums[code] / Decimal(product_counts[code])
        for code in product_sums
    }

    anomalies: List[AnomalyIndicator] = []
    for c in claims:
        score = 0
        reasons: List[str] = []

        # 1. High payout-to-limit ratio (>= 70%)
        ratio = c.claimed_amount / c.coverage_limit
        if ratio >= Decimal("0.70"):
            score += 40
            reasons.append(f"High claimed-to-limit ratio ({q2(ratio * HUNDRED)}%).")

        # 2. Early-policy claim (<= 14 days from policy_effective_date)
        days_since_start = (c.incident_date - c.policy_effective_date).days
        if 0 <= days_since_start <= 14:
            score += 35
            reasons.append(f"Incident occurred {days_since_start} day(s) after policy effective date.")

        # 3. Rapid repeat claim on same policy within 30 days
        siblings = claims_by_policy[c.policy_id]
        if len(siblings) > 1:
            has_close_repeat = any(
                other.claim_id != c.claim_id
                and abs((c.incident_date - other.incident_date).days) <= 30
                for other in siblings
            )
            if has_close_repeat:
                score += 35
                reasons.append("Multiple claims filed on same policy within 30-day window.")

        # 4. Outlier amount (>= 2.0x product-line mean, when at least 2 claims exist)
        if product_counts[c.product_code] >= 2:
            mean_val = product_means[c.product_code]
            if c.claimed_amount >= mean_val * Decimal("2.0"):
                score += 30
                reasons.append(f"Claimed amount exceeds 2.0x product-line mean ({q2(mean_val)}).")

        capped_score = min(100, score)
        if capped_score >= min_score and reasons:
            anomalies.append(
                AnomalyIndicator(
                    claim_id=c.claim_id,
                    policy_id=c.policy_id,
                    product_code=c.product_code,
                    score=capped_score,
                    reasons=reasons,
                )
            )

    anomalies.sort(key=lambda a: a.score, reverse=True)
    return AnomaliesResponse(
        total_evaluated=len(claims),
        flagged_count=len(anomalies),
        anomalies=anomalies,
    )


def compute_risk_report(claims: List[SyntheticClaimRecord]) -> RiskReportResponse:
    if not claims:
        return RiskReportResponse(
            overall_loss_ratio_percent=ZERO,
            approval_rate_percent=ZERO,
            rejection_rate_percent=ZERO,
            buckets=[],
        )

    grouped: Dict[tuple[str, str], List[SyntheticClaimRecord]] = defaultdict(list)
    for c in claims:
        grouped[(c.product_code, c.region)].append(c)

    buckets: List[RiskReportBucket] = []
    total_approved_all = ZERO
    total_premium_all = ZERO
    seen_policies_all: Dict[str, Decimal] = {}
    decided_all = 0
    approved_all = 0
    rejected_all = 0

    for (product_code, region), items in sorted(grouped.items()):
        claimed_sum = sum((i.claimed_amount for i in items), ZERO)
        approved_sum = sum((i.approved_amount or ZERO for i in items), ZERO)

        policy_premiums: Dict[str, Decimal] = {}
        decided = 0
        approved_cnt = 0
        rejected_cnt = 0
        for i in items:
            policy_premiums[i.policy_id] = i.annual_premium
            seen_policies_all[i.policy_id] = i.annual_premium
            if i.status in ("approved", "settled"):
                decided += 1
                approved_cnt += 1
                decided_all += 1
                approved_all += 1
            elif i.status == "rejected":
                decided += 1
                rejected_cnt += 1
                decided_all += 1
                rejected_all += 1

        premium_sum = sum(policy_premiums.values(), ZERO)
        loss_ratio = q2((approved_sum / premium_sum) * HUNDRED) if premium_sum > ZERO else ZERO
        app_rate = q2((Decimal(approved_cnt) / Decimal(decided)) * HUNDRED) if decided > 0 else ZERO
        rej_rate = q2((Decimal(rejected_cnt) / Decimal(decided)) * HUNDRED) if decided > 0 else ZERO

        total_approved_all += approved_sum
        buckets.append(
            RiskReportBucket(
                product_code=product_code,
                region=region,  # type: ignore[arg-type]
                claim_count=len(items),
                total_claimed=q2(claimed_sum),
                total_approved=q2(approved_sum),
                total_premium=q2(premium_sum),
                loss_ratio_percent=loss_ratio,
                approval_rate_percent=app_rate,
                rejection_rate_percent=rej_rate,
            )
        )

    total_premium_all = sum(seen_policies_all.values(), ZERO)
    overall_loss = (
        q2((total_approved_all / total_premium_all) * HUNDRED)
        if total_premium_all > ZERO
        else ZERO
    )
    overall_app = q2((Decimal(approved_all) / Decimal(decided_all)) * HUNDRED) if decided_all > 0 else ZERO
    overall_rej = q2((Decimal(rejected_all) / Decimal(decided_all)) * HUNDRED) if decided_all > 0 else ZERO

    return RiskReportResponse(
        overall_loss_ratio_percent=overall_loss,
        approval_rate_percent=overall_app,
        rejection_rate_percent=overall_rej,
        buckets=buckets,
    )


def evaluate_claims_dataset(
    claims: List[SyntheticClaimRecord],
    min_anomaly_score: int = 40,
) -> ClaimsEvaluateResponse:
    return ClaimsEvaluateResponse(
        summary=compute_claims_summary(claims),
        anomalies=detect_claim_anomalies(claims, min_score=min_anomaly_score),
        risk_report=compute_risk_report(claims),
    )
