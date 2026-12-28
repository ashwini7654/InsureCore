export type UserRole =
  | "policyholder"
  | "agent"
  | "underwriter"
  | "claims_officer"
  | "finance_officer"
  | "administrator";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  organization?: string;
}

export type ProductCategory = "auto" | "property" | "cyber" | "health";

export interface InsuranceProduct {
  id: string;
  code: string;
  name: string;
  category: ProductCategory;
  summary: string;
  baseRatePercent: number;
  minCoverage: number;
  maxCoverage: number;
  defaultDeductible: number;
  highlights: string[];
}

export type QuoteStatus =
  | "draft"
  | "quoted"
  | "pending_underwriting"
  | "approved"
  | "declined"
  | "bound";

export interface PremiumBreakdown {
  basePremium: number;
  riskAdjustment: number;
  deductibleCredit: number;
  taxesAndFees: number;
  totalAnnualPremium: number;
  monthlyInstallment: number;
}

export interface Quote {
  id: string;
  quoteNumber: string;
  productId: string;
  productName: string;
  applicantName: string;
  applicantEmail: string;
  coverageAmount: number;
  deductible: number;
  riskRegion: "low" | "moderate" | "elevated";
  effectiveDate: string;
  status: QuoteStatus;
  riskScore: number;
  breakdown: PremiumBreakdown;
  createdByRole: UserRole;
  createdAt: string;
  underwriterNotes?: string;
}

export type PolicyStatus =
  | "active"
  | "pending_renewal"
  | "endorsed"
  | "expired"
  | "cancelled";

export interface Policy {
  id: string;
  policyNumber: string;
  productName: string;
  category: ProductCategory;
  holderName: string;
  holderEmail: string;
  coverageAmount: number;
  deductible: number;
  annualPremium: number;
  effectiveDate: string;
  expiryDate: string;
  status: PolicyStatus;
  endorsementCount: number;
}

export type ClaimStatus =
  | "submitted"
  | "completeness_check"
  | "under_review"
  | "approved"
  | "rejected"
  | "appealed"
  | "settled";

export type SettlementStatus = "not_applicable" | "pending_payout" | "processing" | "paid";

export interface ClaimEvidence {
  id: string;
  fileName: string;
  fileType: string;
  fileSizeKb: number;
  uploadedAt: string;
  verified: boolean;
}

export interface Claim {
  id: string;
  claimNumber: string;
  policyId: string;
  policyNumber: string;
  holderName: string;
  incidentDate: string;
  incidentType: string;
  claimedAmount: number;
  approvedAmount?: number;
  description: string;
  status: ClaimStatus;
  settlementStatus: SettlementStatus;
  evidence: ClaimEvidence[];
  submittedAt: string;
  reviewerNotes?: string;
  anomalyFlag?: "none" | "elevated_amount" | "rapid_submission";
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  action: string;
  entityType: "quote" | "policy" | "claim" | "settlement" | "auth";
  entityId: string;
  outcome: "success" | "denied";
}

export interface AdminKpiSummary {
  activePolicies: number;
  openQuotes: number;
  pendingClaims: number;
  monthlyPremiumVolume: number;
  lossRatioPercent: number;
  avgClaimCycleDays: number;
}
