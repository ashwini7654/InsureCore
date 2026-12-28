import type {
  AppealRecord,
  AuditLogRecord,
  ClaimRecord,
  InsuranceProduct,
  PolicyRecord,
  QuoteRecord,
  RefreshTokenRecord,
  SettlementRecord,
  UserRecord,
} from "../types/domain.js";

export const DEFAULT_PRODUCTS: InsuranceProduct[] = [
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

/**
 * Repository boundary designed to be swapped onto PostgreSQL in the database layer
 * without altering service or controller business logic.
 */
export interface InsuranceRepository {
  // Users & Tokens
  findUserByEmail(email: string): Promise<UserRecord | undefined>;
  findUserById(id: string): Promise<UserRecord | undefined>;
  createUser(user: UserRecord): Promise<UserRecord>;
  saveRefreshToken(token: RefreshTokenRecord): Promise<void>;
  findRefreshToken(tokenId: string): Promise<RefreshTokenRecord | undefined>;
  revokeRefreshToken(tokenId: string): Promise<void>;

  // Products & Quotes
  listProducts(): Promise<InsuranceProduct[]>;
  findProductById(id: string): Promise<InsuranceProduct | undefined>;
  listQuotes(): Promise<QuoteRecord[]>;
  findQuoteById(id: string): Promise<QuoteRecord | undefined>;
  saveQuote(quote: QuoteRecord): Promise<QuoteRecord>;

  // Policies
  listPolicies(): Promise<PolicyRecord[]>;
  findPolicyById(id: string): Promise<PolicyRecord | undefined>;
  savePolicy(policy: PolicyRecord): Promise<PolicyRecord>;

  // Claims, Appeals & Settlements
  listClaims(): Promise<ClaimRecord[]>;
  findClaimById(id: string): Promise<ClaimRecord | undefined>;
  saveClaim(claim: ClaimRecord): Promise<ClaimRecord>;
  listAppeals(): Promise<AppealRecord[]>;
  findAppealById(id: string): Promise<AppealRecord | undefined>;
  saveAppeal(appeal: AppealRecord): Promise<AppealRecord>;
  listSettlements(): Promise<SettlementRecord[]>;
  findSettlementByClaimId(claimId: string): Promise<SettlementRecord | undefined>;
  findSettlementByIdempotencyKey(key: string): Promise<SettlementRecord | undefined>;
  saveSettlement(settlement: SettlementRecord): Promise<SettlementRecord>;

  // Audit
  appendAuditLog(entry: AuditLogRecord): Promise<void>;
  listAuditLogs(): Promise<AuditLogRecord[]>;
}

export class InMemoryInsuranceRepository implements InsuranceRepository {
  private users = new Map<string, UserRecord>();
  private refreshTokens = new Map<string, RefreshTokenRecord>();
  private products: InsuranceProduct[] = [...DEFAULT_PRODUCTS];
  private quotes = new Map<string, QuoteRecord>();
  private policies = new Map<string, PolicyRecord>();
  private claims = new Map<string, ClaimRecord>();
  private appeals = new Map<string, AppealRecord>();
  private settlements = new Map<string, SettlementRecord>();
  private auditLogs: AuditLogRecord[] = [];

  async findUserByEmail(email: string): Promise<UserRecord | undefined> {
    const normalized = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === normalized) return u;
    }
    return undefined;
  }

  async findUserById(id: string): Promise<UserRecord | undefined> {
    return this.users.get(id);
  }

  async createUser(user: UserRecord): Promise<UserRecord> {
    this.users.set(user.id, user);
    return user;
  }

  async saveRefreshToken(token: RefreshTokenRecord): Promise<void> {
    this.refreshTokens.set(token.tokenId, token);
  }

  async findRefreshToken(tokenId: string): Promise<RefreshTokenRecord | undefined> {
    return this.refreshTokens.get(tokenId);
  }

  async revokeRefreshToken(tokenId: string): Promise<void> {
    const existing = this.refreshTokens.get(tokenId);
    if (existing) {
      this.refreshTokens.set(tokenId, { ...existing, revoked: true });
    }
  }

  async listProducts(): Promise<InsuranceProduct[]> {
    return [...this.products];
  }

  async findProductById(id: string): Promise<InsuranceProduct | undefined> {
    return this.products.find((p) => p.id === id);
  }

  async listQuotes(): Promise<QuoteRecord[]> {
    return Array.from(this.quotes.values());
  }

  async findQuoteById(id: string): Promise<QuoteRecord | undefined> {
    return this.quotes.get(id);
  }

  async saveQuote(quote: QuoteRecord): Promise<QuoteRecord> {
    this.quotes.set(quote.id, quote);
    return quote;
  }

  async listPolicies(): Promise<PolicyRecord[]> {
    return Array.from(this.policies.values());
  }

  async findPolicyById(id: string): Promise<PolicyRecord | undefined> {
    return this.policies.get(id);
  }

  async savePolicy(policy: PolicyRecord): Promise<PolicyRecord> {
    this.policies.set(policy.id, policy);
    return policy;
  }

  async listClaims(): Promise<ClaimRecord[]> {
    return Array.from(this.claims.values());
  }

  async findClaimById(id: string): Promise<ClaimRecord | undefined> {
    return this.claims.get(id);
  }

  async saveClaim(claim: ClaimRecord): Promise<ClaimRecord> {
    this.claims.set(claim.id, claim);
    return claim;
  }

  async listAppeals(): Promise<AppealRecord[]> {
    return Array.from(this.appeals.values());
  }

  async findAppealById(id: string): Promise<AppealRecord | undefined> {
    return this.appeals.get(id);
  }

  async saveAppeal(appeal: AppealRecord): Promise<AppealRecord> {
    this.appeals.set(appeal.id, appeal);
    return appeal;
  }

  async listSettlements(): Promise<SettlementRecord[]> {
    return Array.from(this.settlements.values());
  }

  async findSettlementByClaimId(claimId: string): Promise<SettlementRecord | undefined> {
    for (const s of this.settlements.values()) {
      if (s.claimId === claimId) return s;
    }
    return undefined;
  }

  async findSettlementByIdempotencyKey(key: string): Promise<SettlementRecord | undefined> {
    for (const s of this.settlements.values()) {
      if (s.idempotencyKey === key) return s;
    }
    return undefined;
  }

  async saveSettlement(settlement: SettlementRecord): Promise<SettlementRecord> {
    this.settlements.set(settlement.id, settlement);
    return settlement;
  }

  async appendAuditLog(entry: AuditLogRecord): Promise<void> {
    this.auditLogs.unshift(entry);
  }

  async listAuditLogs(): Promise<AuditLogRecord[]> {
    return [...this.auditLogs];
  }
}
