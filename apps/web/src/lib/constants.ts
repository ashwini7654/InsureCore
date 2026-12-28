import type {
  InsuranceProduct,
  PremiumBreakdown,
  UserRole,
} from "@/types/insurance";

export const ROLE_LABELS: Record<UserRole, string> = {
  policyholder: "Policyholder",
  agent: "Insurance Agent",
  underwriter: "Underwriter",
  claims_officer: "Claims Officer",
  finance_officer: "Finance Officer",
  administrator: "Administrator",
};

export const ROLE_PORTAL_ROUTES: Record<UserRole, string> = {
  policyholder: "/portal/policyholder",
  agent: "/portal/agent",
  underwriter: "/portal/underwriter",
  claims_officer: "/portal/claims",
  finance_officer: "/portal/claims",
  administrator: "/portal/admin",
};

export const INSURANCE_PRODUCTS: InsuranceProduct[] = [
  {
    id: "prod-auto-comp",
    code: "AUTO-COMP-2026",
    name: "Auto Comprehensive Shield",
    category: "auto",
    summary:
      "Full collision, theft, weather, and third-party liability protection with roadside dispatch.",
    baseRatePercent: 2.15,
    minCoverage: 15000,
    maxCoverage: 250000,
    defaultDeductible: 1000,
    highlights: [
      "Zero-depreciation parts coverage",
      "24/7 digital first-notice-of-loss",
      "Rental replacement up to 30 days",
    ],
  },
  {
    id: "prod-prop-comm",
    code: "PROP-COMM-2026",
    name: "Commercial Property Guard",
    category: "property",
    summary:
      "Building, equipment, inventory, and business interruption protection for modern enterprises.",
    baseRatePercent: 1.45,
    minCoverage: 50000,
    maxCoverage: 5000000,
    defaultDeductible: 2500,
    highlights: [
      "Replacement-cost valuation",
      "Business interruption up to 12 months",
      "Equipment breakdown endorsement",
    ],
  },
  {
    id: "prod-cyber-pro",
    code: "CYBER-PRO-2026",
    name: "Cyber & Data Resilience",
    category: "cyber",
    summary:
      "Incident response, ransomware recovery, regulatory defense, and third-party breach liability.",
    baseRatePercent: 1.85,
    minCoverage: 100000,
    maxCoverage: 10000000,
    defaultDeductible: 5000,
    highlights: [
      "Forensic response SLA under 4 hours",
      "Regulatory fine & notification coverage",
      "Cloud infrastructure interruption",
    ],
  },
  {
    id: "prod-health-exec",
    code: "HLTH-EXEC-2026",
    name: "Essential Health & Life Plus",
    category: "health",
    summary:
      "Inpatient, surgical, preventive care, and term life protection for individuals and teams.",
    baseRatePercent: 1.65,
    minCoverage: 25000,
    maxCoverage: 1500000,
    defaultDeductible: 500,
    highlights: [
      "Cashless network hospital access",
      "Annual preventive diagnostics",
      "Direct beneficiary term benefit",
    ],
  },
];

export function calculatePreviewBreakdown(
  product: InsuranceProduct,
  coverageAmount: number,
  deductible: number,
  riskRegion: "low" | "moderate" | "elevated"
): PremiumBreakdown {
  const basePremium = Math.round((coverageAmount * product.baseRatePercent) / 100);
  const regionMultiplier =
    riskRegion === "low" ? 0 : riskRegion === "moderate" ? 0.12 : 0.28;
  const riskAdjustment = Math.round(basePremium * regionMultiplier);
  const deductibleCredit = Math.min(
    Math.round(basePremium * 0.2),
    Math.round(deductible * 0.18)
  );
  const subtotal = Math.max(250, basePremium + riskAdjustment - deductibleCredit);
  const taxesAndFees = Math.round(subtotal * 0.06);
  const totalAnnualPremium = subtotal + taxesAndFees;
  const monthlyInstallment = Math.round(totalAnnualPremium / 12);

  return {
    basePremium,
    riskAdjustment,
    deductibleCredit,
    taxesAndFees,
    totalAnnualPremium,
    monthlyInstallment,
  };
}
