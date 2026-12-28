import {
  calculatePreviewBreakdown,
  INITIAL_ADMIN_KPIS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CLAIMS,
  INITIAL_POLICIES,
  INITIAL_QUOTES,
  INSURANCE_PRODUCTS,
} from "@/lib/mock-data";
import type {
  AdminKpiSummary,
  AuditLogEntry,
  AuthUser,
  Claim,
  ClaimEvidence,
  InsuranceProduct,
  Policy,
  Quote,
  UserRole,
} from "@/types/insurance";
import type {
  ClaimDecisionInput,
  ClaimSubmissionInput,
  LoginInput,
  QuoteRequestInput,
  SignupInput,
} from "@/lib/schemas";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

/**
 * In-memory synthetic store for standalone frontend execution before
 * the Express API is connected. All mutations return new snapshots.
 */
let quotesStore: Quote[] = [...INITIAL_QUOTES];
let policiesStore: Policy[] = [...INITIAL_POLICIES];
let claimsStore: Claim[] = [...INITIAL_CLAIMS];
let auditStore: AuditLogEntry[] = [...INITIAL_AUDIT_LOGS];

export function resetSyntheticStore(): void {
  quotesStore = [...INITIAL_QUOTES];
  policiesStore = [...INITIAL_POLICIES];
  claimsStore = [...INITIAL_CLAIMS];
  auditStore = [...INITIAL_AUDIT_LOGS];
}

interface ApiEnvelope<T> {
  success: boolean;
  requestId?: string;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
}

async function tryBackendFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (!API_BASE_URL || typeof window === "undefined") return null;
  if (process.env.NEXT_PUBLIC_USE_API !== "true") return null;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let safeMessage = "Request failed. Please verify your input and try again.";
    try {
      const payload = (await response.json()) as ApiEnvelope<unknown> & { message?: string };
      if (payload?.error?.message) safeMessage = payload.error.message;
      else if (payload?.message) safeMessage = payload.message;
    } catch {
      // Ignore unparseable error body
    }
    throw new Error(safeMessage);
  }

  const payload = (await response.json()) as ApiEnvelope<T> | T;
  if (payload && typeof payload === "object" && "success" in payload && "data" in payload) {
    return (payload as ApiEnvelope<T>).data as T;
  }
  return payload as T;
}

async function authRequest<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let safeMessage = "Authentication failed. Please check your credentials and try again.";
    try {
      const payload = (await response.json()) as ApiEnvelope<unknown> & { message?: string };
      if (payload?.error?.message) safeMessage = payload.error.message;
      else if (payload?.message) safeMessage = payload.message;
    } catch {
      // Ignore unparseable error body
    }
    throw new Error(safeMessage);
  }

  const payload = (await response.json()) as ApiEnvelope<T> | T;
  if (payload && typeof payload === "object" && "success" in payload && "data" in payload) {
    return (payload as ApiEnvelope<T>).data as T;
  }
  return payload as T;
}

export const insuranceApi = {
  async login(input: LoginInput): Promise<AuthUser> {
    const data = await authRequest<{ user: AuthUser }>("/auth/login", input);
    return data.user;
  },

  async signup(input: SignupInput): Promise<AuthUser> {
    const data = await authRequest<{ user: AuthUser }>("/auth/signup", input);
    return data.user;
  },

  async listProducts(): Promise<InsuranceProduct[]> {
    return INSURANCE_PRODUCTS;
  },

  async listQuotes(): Promise<Quote[]> {
    const remote = await tryBackendFetch<Quote[]>("/quotes");
    if (remote) return remote;
    return [...quotesStore];
  },

  async createQuote(
    input: QuoteRequestInput,
    createdByRole: UserRole,
    options?: { simulateFailure?: boolean }
  ): Promise<Quote> {
    if (options?.simulateFailure) {
      throw new Error("Quote pricing service is temporarily unavailable. Please retry.");
    }

    const remote = await tryBackendFetch<Quote>("/quotes", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (remote) return remote;

    const product = INSURANCE_PRODUCTS.find((p) => p.id === input.productId);
    if (!product) {
      throw new Error("Selected insurance product could not be found.");
    }

    const breakdown = calculatePreviewBreakdown(
      product,
      input.coverageAmount,
      input.deductible,
      input.riskRegion
    );

    const riskScore =
      input.riskRegion === "low" ? 28 : input.riskRegion === "moderate" ? 56 : 79;

    const newQuote: Quote = {
      id: `qt-${Date.now()}`,
      quoteNumber: `Q-2026-${String(quotesStore.length + 904).padStart(4, "0")}`,
      productId: product.id,
      productName: product.name,
      applicantName: input.applicantName,
      applicantEmail: input.applicantEmail,
      coverageAmount: input.coverageAmount,
      deductible: input.deductible,
      riskRegion: input.riskRegion,
      effectiveDate: input.effectiveDate,
      status:
        riskScore >= 60 || input.coverageAmount >= 500000
          ? "pending_underwriting"
          : "quoted",
      riskScore,
      breakdown,
      createdByRole,
      createdAt: new Date().toISOString(),
    };

    quotesStore = [newQuote, ...quotesStore];
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: input.applicantName,
        role: createdByRole,
        action: `Created quote ${newQuote.quoteNumber} for ${product.name}`,
        entityType: "quote",
        entityId: newQuote.id,
        outcome: "success",
      },
      ...auditStore,
    ];

    return newQuote;
  },

  async reviewQuote(
    quoteId: string,
    decision: "approved" | "declined",
    notes: string,
    actor: AuthUser
  ): Promise<Quote> {
    if (actor.role !== "underwriter" && actor.role !== "administrator") {
      throw new Error("You are not authorized to make underwriting decisions.");
    }

    const remote = await tryBackendFetch<Quote>(`/quotes/${quoteId}/review`, {
      method: "POST",
      body: JSON.stringify({ decision, notes }),
    });
    if (remote) return remote;

    const target = quotesStore.find((q) => q.id === quoteId);
    if (!target) {
      throw new Error("Quote record was not found.");
    }

    const updated: Quote = {
      ...target,
      status: decision,
      underwriterNotes: notes || (decision === "approved" ? "Approved by underwriting." : "Declined by underwriting."),
    };
    quotesStore = quotesStore.map((q) => (q.id === quoteId ? updated : q));
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: actor.fullName,
        role: actor.role,
        action: `${decision === "approved" ? "Approved" : "Declined"} quote ${target.quoteNumber}`,
        entityType: "quote",
        entityId: quoteId,
        outcome: "success",
      },
      ...auditStore,
    ];

    return updated;
  },

  async listPolicies(): Promise<Policy[]> {
    const remote = await tryBackendFetch<Policy[]>("/policies");
    if (remote) return remote;
    return [...policiesStore];
  },

  async listClaims(): Promise<Claim[]> {
    const remote = await tryBackendFetch<Claim[]>("/claims");
    if (remote) return remote;
    return [...claimsStore];
  },

  async submitClaim(
    input: ClaimSubmissionInput,
    evidenceFiles: File[],
    actor: AuthUser
  ): Promise<Claim> {
    const policy = policiesStore.find((p) => p.id === input.policyId);
    if (!policy) {
      throw new Error("Selected policy could not be found.");
    }

    const evidence: ClaimEvidence[] = evidenceFiles.map((file, idx) => ({
      id: `ev-${Date.now()}-${idx}`,
      fileName: file.name,
      fileType: file.type || "application/octet-stream",
      fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
      uploadedAt: new Date().toISOString(),
      verified: true,
    }));

    const newClaim: Claim = {
      id: `clm-${Date.now()}`,
      claimNumber: `CLM-2026-${String(claimsStore.length + 7004)}`,
      policyId: policy.id,
      policyNumber: policy.policyNumber,
      holderName: actor.fullName,
      incidentDate: input.incidentDate,
      incidentType: input.incidentType,
      claimedAmount: input.claimedAmount,
      description: input.description,
      status: evidence.length > 0 ? "under_review" : "completeness_check",
      settlementStatus: "not_applicable",
      evidence,
      submittedAt: new Date().toISOString(),
      anomalyFlag: input.claimedAmount > policy.coverageAmount * 0.5 ? "elevated_amount" : "none",
    };

    claimsStore = [newClaim, ...claimsStore];
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: actor.fullName,
        role: actor.role,
        action: `Submitted claim ${newClaim.claimNumber} against ${policy.policyNumber}`,
        entityType: "claim",
        entityId: newClaim.id,
        outcome: "success",
      },
      ...auditStore,
    ];

    return newClaim;
  },

  async decideClaim(
    claimId: string,
    input: ClaimDecisionInput,
    actor: AuthUser
  ): Promise<Claim> {
    if (actor.role !== "claims_officer" && actor.role !== "administrator") {
      throw new Error("Only authorized claims officers can record claim decisions.");
    }

    const target = claimsStore.find((c) => c.id === claimId);
    if (!target) {
      throw new Error("Claim record could not be found.");
    }

    const updated: Claim = {
      ...target,
      status: input.decision,
      approvedAmount:
        input.decision === "approved"
          ? input.approvedAmount ?? target.claimedAmount
          : undefined,
      settlementStatus:
        input.decision === "approved" ? "pending_payout" : "not_applicable",
      reviewerNotes: input.rationale,
    };

    claimsStore = claimsStore.map((c) => (c.id === claimId ? updated : c));
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: actor.fullName,
        role: actor.role,
        action: `Updated claim ${target.claimNumber} to ${input.decision}`,
        entityType: "claim",
        entityId: claimId,
        outcome: "success",
      },
      ...auditStore,
    ];

    return updated;
  },

  async markClaimSettled(claimId: string, actor: AuthUser): Promise<Claim> {
    if (actor.role !== "finance_officer" && actor.role !== "administrator") {
      throw new Error("Only authorized finance officers can release claim settlements.");
    }

    const remote = await tryBackendFetch<{ id: string }>("/settlements", {
      method: "POST",
      headers: {
        "Idempotency-Key": `web-stl-${claimId}`,
      },
      body: JSON.stringify({ claimId }),
    });
    if (remote) {
      const refreshed = await tryBackendFetch<Claim>(`/claims/${claimId}`);
      if (refreshed) return refreshed;
    }

    const target = claimsStore.find((c) => c.id === claimId);
    if (!target || target.status !== "approved") {
      throw new Error("Only approved claims can be settled.");
    }

    const updated: Claim = {
      ...target,
      status: "settled",
      settlementStatus: "paid",
    };

    claimsStore = claimsStore.map((c) => (c.id === claimId ? updated : c));
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: actor.fullName,
        role: actor.role,
        action: `Settled claim ${target.claimNumber} ($${(target.approvedAmount ?? target.claimedAmount).toLocaleString()})`,
        entityType: "settlement",
        entityId: claimId,
        outcome: "success",
      },
      ...auditStore,
    ];

    return updated;
  },

  async getAdminSummary(): Promise<{
    kpis: AdminKpiSummary;
    auditLogs: AuditLogEntry[];
  }> {
    return {
      kpis: {
        ...INITIAL_ADMIN_KPIS,
        openQuotes: INITIAL_ADMIN_KPIS.openQuotes + quotesStore.length - INITIAL_QUOTES.length,
        pendingClaims: claimsStore.filter(
          (c) => c.status === "submitted" || c.status === "under_review" || c.status === "completeness_check"
        ).length,
      },
      auditLogs: [...auditStore],
    };
  },
};
