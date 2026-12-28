from __future__ import annotations

from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_analytics_summary_anomalies_and_risk_report_success() -> None:
    summary = client.get("/api/v1/analytics/claims/summary")
    assert summary.status_code == 200
    s_body = summary.json()
    assert s_body["advisory_only"] is True
    assert s_body["total_claims"] == 5
    assert s_body["processing_time"]["sample_size"] == 4
    assert Decimal(s_body["processing_time"]["avg_hours"]) > Decimal("0")

    anomalies = client.get("/api/v1/analytics/claims/anomalies")
    assert anomalies.status_code == 200
    a_body = anomalies.json()
    assert a_body["advisory_only"] is True
    assert a_body["flagged_count"] >= 1
    assert a_body["anomalies"][0]["recommended_action"] == "human_review_required"

    risk = client.get("/api/v1/analytics/risk-report")
    assert risk.status_code == 200
    r_body = risk.json()
    assert r_body["advisory_only"] is True
    assert len(r_body["buckets"]) >= 4


def test_analytics_summary_filtering() -> None:
    by_product = client.get(
        "/api/v1/analytics/claims/summary",
        params={"product_code": "AUTO-COMP-2026"},
    )
    assert by_product.status_code == 200
    assert by_product.json()["total_claims"] == 2

    by_region_status = client.get(
        "/api/v1/analytics/claims/summary",
        params={"region": "elevated", "status": "settled"},
    )
    assert by_region_status.status_code == 200
    assert by_region_status.json()["total_claims"] == 1
    assert by_region_status.json()["volumes_by_product"]["CYBER-PRO-2026"] == 1


def test_analytics_empty_dataset_handles_zero_division() -> None:
    res = client.post(
        "/api/v1/analytics/claims/evaluate",
        json={"claims": [], "min_anomaly_score": 40},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["advisory_only"] is True
    assert body["summary"]["total_claims"] == 0
    assert Decimal(body["summary"]["processing_time"]["avg_hours"]) == Decimal("0.00")
    assert body["anomalies"]["flagged_count"] == 0
    assert Decimal(body["risk_report"]["overall_loss_ratio_percent"]) == Decimal("0.00")


def test_analytics_anomaly_flagging_correctness() -> None:
    custom_claims = [
        {
            "claim_id": "C-NORMAL",
            "policy_id": "P-100",
            "product_code": "AUTO-COMP-2026",
            "region": "low",
            "status": "settled",
            "policy_effective_date": "2026-01-01",
            "incident_date": "2026-06-01",
            "submitted_at": "2026-06-02T10:00:00Z",
            "decided_at": "2026-06-03T10:00:00Z",
            "claimed_amount": "1500.00",
            "approved_amount": "1000.00",
            "coverage_limit": "50000.00",
            "annual_premium": "1200.00",
        },
        {
            "claim_id": "C-OUTLIER-EARLY",
            "policy_id": "P-200",
            "product_code": "AUTO-COMP-2026",
            "region": "elevated",
            "status": "under_review",
            "policy_effective_date": "2026-06-01",
            "incident_date": "2026-06-05",
            "submitted_at": "2026-06-06T10:00:00Z",
            "decided_at": None,
            "claimed_amount": "45000.00",
            "approved_amount": None,
            "coverage_limit": "50000.00",
            "annual_premium": "1400.00",
        },
        {
            "claim_id": "C-REPEAT",
            "policy_id": "P-200",
            "product_code": "AUTO-COMP-2026",
            "region": "elevated",
            "status": "submitted",
            "policy_effective_date": "2026-06-01",
            "incident_date": "2026-06-20",
            "submitted_at": "2026-06-21T10:00:00Z",
            "decided_at": None,
            "claimed_amount": "2000.00",
            "approved_amount": None,
            "coverage_limit": "50000.00",
            "annual_premium": "1400.00",
        },
    ]

    res = client.post(
        "/api/v1/analytics/claims/evaluate",
        json={"claims": custom_claims, "min_anomaly_score": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["advisory_only"] is True
    flagged_ids = {a["claim_id"]: a for a in body["anomalies"]["anomalies"]}
    assert "C-OUTLIER-EARLY" in flagged_ids
    assert "C-REPEAT" in flagged_ids
    assert "C-NORMAL" not in flagged_ids
    assert flagged_ids["C-OUTLIER-EARLY"]["score"] == 100


def test_analytics_invalid_input_returns_422() -> None:
    res = client.post(
        "/api/v1/analytics/claims/evaluate",
        json={
            "claims": [
                {
                    "claim_id": "C-BAD",
                    "policy_id": "P-BAD",
                    "product_code": "AUTO-COMP-2026",
                    "region": "low",
                    "status": "submitted",
                    "policy_effective_date": "2026-01-01",
                    "incident_date": "2026-02-01",
                    "submitted_at": "2026-02-02T10:00:00Z",
                    "claimed_amount": "-500.00",
                    "coverage_limit": "50000.00",
                    "annual_premium": "1000.00",
                }
            ]
        },
    )
    assert res.status_code == 422
