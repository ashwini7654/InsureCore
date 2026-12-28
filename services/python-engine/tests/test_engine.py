from __future__ import annotations

from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_ready_and_rules_endpoints() -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["rule_version"] == "2026.1.0"

    rules = client.get("/api/v1/rules")
    assert rules.status_code == 200
    codes = {p["product_code"] for p in rules.json()["products"]}
    assert codes == {"AUTO-COMP-2026", "PROP-COMM-2026", "CYBER-PRO-2026", "HLTH-EXEC-2026"}


def test_quote_rating_exact_decimal_rounding_across_products() -> None:
    # Auto Comprehensive: 55,000 * 2.150% = 1182.50 base
    # moderate (+12%): 1182.50 * 0.12 = 141.90
    # deductible 1000 * 0.18 = 180.00
    # subtotal = 1182.50 + 141.90 - 180.00 = 1144.40
    # taxes 6% = 68.664 -> 68.66 (ROUND_HALF_UP)
    # total = 1213.06; monthly = 1213.06 / 12 = 101.0883... -> 101.09
    res = client.post(
        "/api/v1/rating/quote",
        json={
            "product_code": "AUTO-COMP-2026",
            "coverage_amount": "55000.00",
            "deductible": "1000.00",
            "risk_region": "moderate",
            "profile_tier": "standard",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["rule_version"] == "2026.1.0"
    assert Decimal(body["base_premium"]) == Decimal("1182.50")
    assert Decimal(body["risk_adjustment"]) == Decimal("141.90")
    assert Decimal(body["deductible_discount"]) == Decimal("180.00")
    assert Decimal(body["taxes_and_fees"]) == Decimal("68.66")
    assert Decimal(body["total_annual_premium"]) == Decimal("1213.06")
    assert Decimal(body["monthly_installment"]) == Decimal("101.09")

    # High-limit loading check on Commercial Property (> 2,000,000)
    prop_res = client.post(
        "/api/v1/rating/quote",
        json={
            "product_code": "PROP-COMM-2026",
            "coverage_amount": "3000000.00",
            "deductible": "5000.00",
            "risk_region": "low",
            "profile_tier": "preferred",
        },
    )
    assert prop_res.status_code == 200
    assert Decimal(prop_res.json()["coverage_limit_loading"]) > Decimal("0.00")


def test_policy_date_eligibility_boundaries() -> None:
    base_payload = {
        "product_code": "AUTO-COMP-2026",
        "policy_status": "active",
        "effective_date": "2026-01-01",
        "expiry_date": "2026-12-31",
        "peril": "collision",
        "coverage_limit": "50000.00",
        "claimed_amount": "3000.00",
    }

    # Day before effective_date -> ineligible
    before = client.post(
        "/api/v1/eligibility/policy",
        json={**base_payload, "incident_date": "2025-12-31"},
    )
    assert before.status_code == 200
    assert before.json()["eligible"] is False
    assert before.json()["rule_version"] == "2026.1.0"

    # Exact effective_date -> eligible
    on_start = client.post(
        "/api/v1/eligibility/policy",
        json={**base_payload, "incident_date": "2026-01-01"},
    )
    assert on_start.json()["eligible"] is True

    # Exact expiry_date -> eligible
    on_end = client.post(
        "/api/v1/eligibility/policy",
        json={**base_payload, "incident_date": "2026-12-31"},
    )
    assert on_end.json()["eligible"] is True

    # Day after expiry_date -> ineligible
    after = client.post(
        "/api/v1/eligibility/policy",
        json={**base_payload, "incident_date": "2027-01-01"},
    )
    assert after.json()["eligible"] is False


def test_claim_deductible_limit_capping_and_exclusions() -> None:
    base_claim = {
        "product_code": "PROP-COMM-2026",
        "policy_status": "active",
        "effective_date": "2026-01-01",
        "expiry_date": "2026-12-31",
        "incident_date": "2026-06-15",
        "peril": "fire",
        "coverage_limit": "25000.00",
        "deductible": "2500.00",
    }

    # Claim below deductible -> $0.00 payable
    below_ded = client.post(
        "/api/v1/rating/claim",
        json={**base_claim, "claimed_amount": "1800.00"},
    )
    assert below_ded.status_code == 200
    assert Decimal(below_ded.json()["payable_amount"]) == Decimal("0.00")

    # Claim exceeding coverage_limit after deductible -> capped at 25000.00
    over_limit = client.post(
        "/api/v1/rating/claim",
        json={**base_claim, "claimed_amount": "40000.00"},
    )
    assert over_limit.status_code == 200
    assert over_limit.json()["capped_at_limit"] is True
    assert Decimal(over_limit.json()["payable_amount"]) == Decimal("25000.00")

    # Excluded peril -> ineligible, $0.00 payable
    excluded = client.post(
        "/api/v1/rating/claim",
        json={**base_claim, "peril": "unendorsed_flood", "claimed_amount": "10000.00"},
    )
    assert excluded.status_code == 200
    assert excluded.json()["eligible"] is False
    assert Decimal(excluded.json()["payable_amount"]) == Decimal("0.00")


def test_invalid_inputs_and_unknown_products() -> None:
    # Negative coverage -> 422
    neg = client.post(
        "/api/v1/rating/quote",
        json={
            "product_code": "AUTO-COMP-2026",
            "coverage_amount": "-1000",
            "deductible": "500",
        },
    )
    assert neg.status_code == 422

    # Inverted dates -> 422
    inv_dates = client.post(
        "/api/v1/eligibility/policy",
        json={
            "product_code": "AUTO-COMP-2026",
            "policy_status": "active",
            "effective_date": "2026-12-31",
            "expiry_date": "2026-01-01",
            "incident_date": "2026-06-01",
            "peril": "collision",
            "coverage_limit": "50000",
            "claimed_amount": "2000",
        },
    )
    assert inv_dates.status_code == 422

    # Unknown product code -> 400
    unknown = client.post(
        "/api/v1/rating/quote",
        json={
            "product_code": "UNKNOWN-999",
            "coverage_amount": "50000",
            "deductible": "1000",
        },
    )
    assert unknown.status_code == 400
