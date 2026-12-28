export type UserRole =
  | "policyholder"
  | "agent"
  | "underwriter"
  | "claims_officer"
  | "finance_officer"
  | "administrator";

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export type PublicUser = Omit<UserRecord, "passwordHash">;

export interface RefreshTokenRecord {
  tokenId: string;
  userId: string;
  revoked: boolean;
  expiresAt: string;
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

export interface PremiumBreakdown {
  basePremium: number;
  riskAdjustment: number;
  deductibleCredit: number;
  taxesAndFees: number;
  totalAnnualPremium: number;
  monthlyInstallment: number;
}

export type QuoteStatus =
  | "draft"
  | "quoted"
  | "pending_underwriting"
  | "approved"
  | "declined"
  | "bound";

export interface QuoteRecord {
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
  createdByUserId: string;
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

export interface EndorsementRecord {
  id: string;
  policyId: string;
  reason: string;
  coverageDelta: number;
  effectiveDate: string;
  createdByUserId: string;
  createdAt: string;
}

export interface PolicyRecord {
  id: string;
  policyNumber: string;
  quoteId?: string;
  productId: string;
  productName: string;
  category: ProductCategory;
  holderUserId: string;
  holderName: string;
  holderEmail: string;
  coverageAmount: number;
  deductible: number;
  annualPremium: number;
  effectiveDate: string;
  expiryDate: string;
  status: PolicyStatus;
  endorsements: EndorsementRecord[];
  createdAt: string;
}

export type ClaimStatus =
  | "submitted"
  | "completeness_check"
  | "under_review"
  | "approved"
  | "rejected"
  | "appealed"
  | "settled";

export interface ClaimEvidenceRecord {
  id: string;
  claimId: string;
  fileName: string;
  fileType: string;
  fileSizeKb: number;
  checksumSha256?: string;
  uploadedByUserId: string;
  uploadedAt: string;
  verified: boolean;
}

export interface ClaimAssessmentRecord {
  id: string;
  claimId: string;
  decision: "approved" | "rejected" | "completeness_check";
  approvedAmount?: number;
  rationale: string;
  assessedByUserId: string;
  assessedAt: string;
}

export interface ClaimRecord {
  id: string;
  claimNumber: string;
  policyId: string;
  policyNumber: string;
  holderUserId: string;
  holderName: string;
  incidentDate: string;
  incidentType: string;
  claimedAmount: number;
  approvedAmount?: number;
  description: string;
  status: ClaimStatus;
  version?: number;
  appealCount?: number;
  assignedToUserId?: string;
  assignedAt?: string;
  evidence: ClaimEvidenceRecord[];
  assessment?: ClaimAssessmentRecord;
  submittedAt: string;
}

export interface AppealRecord {
  id: string;
  claimId: string;
  reason: string;
  status: "submitted" | "upheld" | "overturned";
  submittedByUserId: string;
  reviewedByUserId?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementRecord {
  id: string;
  claimId: string;
  amount: number;
  status: "pending_payout" | "paid";
  idempotencyKey: string;
  authorizedByUserId: string;
  paidAt: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  outcome: "success" | "denied";
}
