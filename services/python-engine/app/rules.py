from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Dict, FrozenSet


ACTIVE_RULE_VERSION = "2026.1.0"
TAX_RATE = Decimal("0.06")
MINIMUM_ANNUAL_PREMIUM = Decimal("250.00")


@dataclass(frozen=True)
class ProductRule:
    product_code: str
    product_name: str
    category: str
    base_rate_percent: Decimal
    min_coverage: Decimal
    max_coverage: Decimal
    default_deductible: Decimal
    high_limit_threshold: Decimal
    high_limit_loading_rate: Decimal
    excluded_perils: FrozenSet[str]


RISK_REGION_FACTORS: Dict[str, Decimal] = {
    "low": Decimal("0.00"),
    "moderate": Decimal("0.12"),
    "elevated": Decimal("0.28"),
}

PROFILE_MULTIPLIERS: Dict[str, Decimal] = {
    "standard": Decimal("1.00"),
    "preferred": Decimal("0.92"),
    "high_risk": Decimal("1.25"),
}

PRODUCT_RULES_2026_1_0: Dict[str, ProductRule] = {
    "AUTO-COMP-2026": ProductRule(
        product_code="AUTO-COMP-2026",
        product_name="Auto Comprehensive Shield",
        category="auto",
        base_rate_percent=Decimal("2.150"),
        min_coverage=Decimal("15000.00"),
        max_coverage=Decimal("250000.00"),
        default_deductible=Decimal("1000.00"),
        high_limit_threshold=Decimal("150000.00"),
        high_limit_loading_rate=Decimal("0.08"),
        excluded_perils=frozenset({"intentional_damage", "commercial_racing", "unlicensed_driver"}),
    ),
    "PROP-COMM-2026": ProductRule(
        product_code="PROP-COMM-2026",
        product_name="Commercial Property Guard",
        category="property",
        base_rate_percent=Decimal("1.450"),
        min_coverage=Decimal("50000.00"),
        max_coverage=Decimal("5000000.00"),
        default_deductible=Decimal("2500.00"),
        high_limit_threshold=Decimal("2000000.00"),
        high_limit_loading_rate=Decimal("0.10"),
        excluded_perils=frozenset({"unendorsed_flood", "nuclear_hazard", "wear_and_tear"}),
    ),
    "CYBER-PRO-2026": ProductRule(
        product_code="CYBER-PRO-2026",
        product_name="Cyber & Data Resilience",
        category="cyber",
        base_rate_percent=Decimal("1.850"),
        min_coverage=Decimal("100000.00"),
        max_coverage=Decimal("10000000.00"),
        default_deductible=Decimal("5000.00"),
        high_limit_threshold=Decimal("5000000.00"),
        high_limit_loading_rate=Decimal("0.12"),
        excluded_perils=frozenset({"prior_known_breach", "intentional_insider_sabotage"}),
    ),
    "HLTH-EXEC-2026": ProductRule(
        product_code="HLTH-EXEC-2026",
        product_name="Essential Health & Life Plus",
        category="health",
        base_rate_percent=Decimal("1.650"),
        min_coverage=Decimal("25000.00"),
        max_coverage=Decimal("1500000.00"),
        default_deductible=Decimal("500.00"),
        high_limit_threshold=Decimal("750000.00"),
        high_limit_loading_rate=Decimal("0.07"),
        excluded_perils=frozenset({"elective_cosmetic", "experimental_non_approved"}),
    ),
}

RULE_SETS: Dict[str, Dict[str, ProductRule]] = {
    ACTIVE_RULE_VERSION: PRODUCT_RULES_2026_1_0,
}


def get_rule_set(rule_version: str | None) -> tuple[str, Dict[str, ProductRule]]:
    version = rule_version or ACTIVE_RULE_VERSION
    if version not in RULE_SETS:
        raise ValueError(f"Unsupported rule_version '{version}'.")
    return version, RULE_SETS[version]
