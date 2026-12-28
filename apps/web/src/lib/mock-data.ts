import type {
  AdminKpiSummary,
  AuditLogEntry,
  AuthUser,
  Claim,
  InsuranceProduct,
  Policy,
  PremiumBreakdown,
  Quote,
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

export const SYNTHETIC_USERS: Record<UserRole, AuthUser> = {
  policyholder: {
    id: "usr-ph-101",
    fullName: "Maya Lin",
    email: "maya.lin@example.com",
    role: "policyholder",
  },
  agent: {
    id: "usr-ag-202",
    fullName: "Daniel Brooks",
    email: "d.brooks@insurecore.example",
    role: "agent",
    organization: "InsureCore Retail Partners",
  },
  underwriter: {
    id: "usr-uw-303",
    fullName: "Priya Nair",
    email: "p.nair@insurecore.example",
    role: "underwriter",
    organization: "InsureCore Risk & Underwriting",
  },
  claims_officer: {
    id: "usr-co-404",
    fullName: "Marcus Vance",
    email: "m.vance@insurecore.example",
    role: "claims_officer",
    organization: "InsureCore Claims Operations",
  },
  finance_officer: {
    id: "usr-fo-505",
    fullName: "Elena Rostova",
    email: "e.rostova@insurecore.example",
    role: "finance_officer",
    organization: "InsureCore Treasury & Settlements",
  },
  administrator: {
    id: "usr-ad-606",
    fullName: "Samuel Okafor",
    email: "s.okafor@insurecore.example",
    role: "administrator",
    organization: "InsureCore Platform Governance",
  },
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

export const INITIAL_QUOTES: Quote[] = [
  {
    id: "qt-9001",
    quoteNumber: "Q-2026-0901",
    productId: "prod-prop-comm",
    productName: "Commercial Property Guard",
    applicantName: "Northwind Logistics LLC",
    applicantEmail: "risk@northwind.example",
    coverageAmount: 1200000,
    deductible: 5000,
    riskRegion: "moderate",
    effectiveDate: "2026-04-01",
    status: "pending_underwriting",
    riskScore: 64,
    breakdown: {
      basePremium: 17400,
      riskAdjustment: 2088,
      deductibleCredit: 900,
      taxesAndFees: 1115,
      totalAnnualPremium: 19703,
      monthlyInstallment: 1642,
    },
    createdByRole: "agent",
    createdAt: "2026-03-18T10:15:00Z",
  },
  {
    id: "qt-9002",
    quoteNumber: "Q-2026-0902",
    productId: "prod-cyber-pro",
    productName: "Cyber & Data Resilience",
    applicantName: "Harbor Health Clinics",
    applicantEmail: "ciso@harborclinics.example",
    coverageAmount: 2500000,
    deductible: 10000,
    riskRegion: "elevated",
    effectiveDate: "2026-04-15",
    status: "pending_underwriting",
    riskScore: 78,
    breakdown: {
      basePremium: 46250,
      riskAdjustment: 12950,
      deductibleCredit: 1800,
      taxesAndFees: 3444,
      totalAnnualPremium: 60844,
      monthlyInstallment: 5070,
    },
    createdByRole: "agent",
    createdAt: "2026-03-20T14:40:00Z",
  },
  {
    id: "qt-9003",
    quoteNumber: "Q-2026-0903",
    productId: "prod-auto-comp",
    productName: "Auto Comprehensive Shield",
    applicantName: "Maya Lin",
    applicantEmail: "maya.lin@example.com",
    coverageAmount: 45000,
    deductible: 1000,
    riskRegion: "low",
    effectiveDate: "2026-04-05",
    status: "approved",
    riskScore: 24,
    breakdown: {
      basePremium: 968,
      riskAdjustment: 0,
      deductibleCredit: 180,
      taxesAndFees: 47,
      totalAnnualPremium: 835,
      monthlyInstallment: 70,
    },
    createdByRole: "policyholder",
    createdAt: "2026-03-22T09:10:00Z",
    underwriterNotes: "Clean 5-year driving history verified.",
  },
];

export const INITIAL_POLICIES: Policy[] = [
  {
    id: "pol-5001",
    policyNumber: "POL-2026-5001",
    productName: "Auto Comprehensive Shield",
    category: "auto",
    holderName: "Maya Lin",
    holderEmail: "maya.lin@example.com",
    coverageAmount: 55000,
    deductible: 1000,
    annualPremium: 1042,
    effectiveDate: "2026-01-15",
    expiryDate: "2027-01-14",
    status: "active",
    endorsementCount: 1,
  },
  {
    id: "pol-5002",
    policyNumber: "POL-2026-5002",
    productName: "Essential Health & Life Plus",
    category: "health",
    holderName: "Maya Lin",
    holderEmail: "maya.lin@example.com",
    coverageAmount: 300000,
    deductible: 500,
    annualPremium: 4860,
    effectiveDate: "2025-11-01",
    expiryDate: "2026-10-31",
    status: "pending_renewal",
    endorsementCount: 0,
  },
  {
    id: "pol-5003",
    policyNumber: "POL-2026-5003",
    productName: "Commercial Property Guard",
    category: "property",
    holderName: "Summit Roasters Inc.",
    holderEmail: "ops@summitroasters.example",
    coverageAmount: 850000,
    deductible: 2500,
    annualPremium: 13120,
    effectiveDate: "2026-02-01",
    expiryDate: "2027-01-31",
    status: "active",
    endorsementCount: 2,
  },
];

export const INITIAL_CLAIMS: Claim[] = [
  {
    id: "clm-7001",
    claimNumber: "CLM-2026-7001",
    policyId: "pol-5001",
    policyNumber: "POL-2026-5001",
    holderName: "Maya Lin",
    incidentDate: "2026-03-10",
    incidentType: "Windshield & Front Bumper Collision",
    claimedAmount: 3450,
    description:
      "Minor highway debris impact damaged front bumper sensor housing and cracked windshield.",
    status: "under_review",
    settlementStatus: "not_applicable",
    evidence: [
      {
        id: "ev-101",
        fileName: "repair-estimate-bay-auto.pdf",
        fileType: "application/pdf",
        fileSizeKb: 428,
        uploadedAt: "2026-03-11T08:30:00Z",
        verified: true,
      },
      {
        id: "ev-102",
        fileName: "front-bumper-photo.jpg",
        fileType: "image/jpeg",
        fileSizeKb: 1120,
        uploadedAt: "2026-03-11T08:32:00Z",
        verified: true,
      },
    ],
    submittedAt: "2026-03-11T08:35:00Z",
    anomalyFlag: "none",
  },
  {
    id: "clm-7002",
    claimNumber: "CLM-2026-7002",
    policyId: "pol-5003",
    policyNumber: "POL-2026-5003",
    holderName: "Summit Roasters Inc.",
    incidentDate: "2026-02-28",
    incidentType: "Water Pipe Burst — Warehouse B",
    claimedAmount: 28400,
    approvedAmount: 25900,
    description:
      "Overhead sprinkler supply line ruptured overnight, damaging packaged inventory and electrical panel.",
    status: "approved",
    settlementStatus: "pending_payout",
    evidence: [
      {
        id: "ev-201",
        fileName: "plumber-inspection-report.pdf",
        fileType: "application/pdf",
        fileSizeKb: 890,
        uploadedAt: "2026-03-01T11:20:00Z",
        verified: true,
      },
      {
        id: "ev-202",
        fileName: "inventory-loss-manifest.csv",
        fileType: "text/csv",
        fileSizeKb: 64,
        uploadedAt: "2026-03-01T11:25:00Z",
        verified: true,
      },
    ],
    submittedAt: "2026-03-01T11:30:00Z",
    reviewerNotes: "Approved minus $2,500 policy deductible.",
    anomalyFlag: "elevated_amount",
  },
  {
    id: "clm-7003",
    claimNumber: "CLM-2026-7003",
    policyId: "pol-5002",
    policyNumber: "POL-2026-5002",
    holderName: "Maya Lin",
    incidentDate: "2026-01-22",
    incidentType: "Outpatient Diagnostic Imaging",
    claimedAmount: 1280,
    approvedAmount: 780,
    description: "MRI diagnostic imaging ordered by orthopedic specialist.",
    status: "settled",
    settlementStatus: "paid",
    evidence: [
      {
        id: "ev-301",
        fileName: "clinic-invoice-jan22.pdf",
        fileType: "application/pdf",
        fileSizeKb: 312,
        uploadedAt: "2026-01-24T15:10:00Z",
        verified: true,
      },
    ],
    submittedAt: "2026-01-24T15:12:00Z",
    reviewerNotes: "Settled after $500 annual deductible applied.",
    anomalyFlag: "none",
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: "aud-1",
    timestamp: "2026-03-25T09:42:11Z",
    actor: "Marcus Vance",
    role: "claims_officer",
    action: "Approved claim CLM-2026-7002 ($25,900 net of deductible)",
    entityType: "claim",
    entityId: "clm-7002",
    outcome: "success",
  },
  {
    id: "aud-2",
    timestamp: "2026-03-25T09:18:04Z",
    actor: "Priya Nair",
    role: "underwriter",
    action: "Approved quote Q-2026-0903 (Risk score 24/100)",
    entityType: "quote",
    entityId: "qt-9003",
    outcome: "success",
  },
  {
    id: "aud-3",
    timestamp: "2026-03-24T17:05:39Z",
    actor: "Daniel Brooks",
    role: "agent",
    action: "Submitted quote Q-2026-0902 for underwriting review",
    entityType: "quote",
    entityId: "qt-9002",
    outcome: "success",
  },
  {
    id: "aud-4",
    timestamp: "2026-03-24T15:22:18Z",
    actor: "Maya Lin",
    role: "policyholder",
    action: "Attempted access to underwriting queue (blocked by RBAC)",
    entityType: "auth",
    entityId: "portal-underwriter",
    outcome: "denied",
  },
];

export const INITIAL_ADMIN_KPIS: AdminKpiSummary = {
  activePolicies: 1482,
  openQuotes: 214,
  pendingClaims: 39,
  monthlyPremiumVolume: 486200,
  lossRatioPercent: 54.8,
  avgClaimCycleDays: 4.2,
};
