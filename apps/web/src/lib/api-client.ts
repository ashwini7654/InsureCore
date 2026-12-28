import { INSURANCE_PRODUCTS } from "@/lib/constants";
import type {
  AdminKpiSummary,
  AuditLogEntry,
  AuthUser,
  Claim,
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

interface ApiEnvelope<T> {
  success: boolean;
  requestId?: string;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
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
      const payload = (await response.json()) as ApiEnvelope<unknown> & {
        message?: string;
      };
      if (payload?.error?.message) safeMessage = payload.error.message;
      else if (payload?.message) safeMessage = payload.message;
    } catch {
      // Ignore unparseable error body
    }
    throw new Error(safeMessage);
  }

  const payload = (await response.json()) as ApiEnvelope<T> | T;
  if (
    payload &&
    typeof payload === "object" &&
    "success" in payload &&
    "data" in payload
  ) {
    return (payload as ApiEnvelope<T>).data as T;
  }
  return payload as T;
}

export const insuranceApi = {
  async login(input: LoginInput): Promise<AuthUser> {
    const data = await apiRequest<{ user: AuthUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return data.user;
  },

  async signup(input: SignupInput): Promise<AuthUser> {
    const data = await apiRequest<{ user: AuthUser }>("/auth/signup", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return data.user;
  },

  async logout(): Promise<void> {
    try {
      await apiRequest<{ loggedOut: boolean }>("/auth/logout", {
        method: "POST",
      });
    } catch {
      // Clear client session even if network fails
    }
  },

  async listProducts(): Promise<InsuranceProduct[]> {
    try {
      return await apiRequest<InsuranceProduct[]>("/products");
    } catch {
      return INSURANCE_PRODUCTS;
    }
  },

  async listQuotes(): Promise<Quote[]> {
    return apiRequest<Quote[]>("/quotes");
  },

  async createQuote(
    input: QuoteRequestInput,
    _createdByRole?: UserRole,
    options?: { simulateFailure?: boolean }
  ): Promise<Quote> {
    if (options?.simulateFailure) {
      throw new Error("Quote pricing service is temporarily unavailable. Please retry.");
    }
    return apiRequest<Quote>("/quotes", {
      method: "POST",
      body: JSON.stringify(input),
    });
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
    return apiRequest<Quote>(`/quotes/${quoteId}/review`, {
      method: "POST",
      body: JSON.stringify({ decision, notes }),
    });
  },

  async listPolicies(): Promise<Policy[]> {
    return apiRequest<Policy[]>("/policies");
  },

  async listClaims(): Promise<Claim[]> {
    return apiRequest<Claim[]>("/claims");
  },

  async submitClaim(
    input: ClaimSubmissionInput,
    evidenceFiles: File[],
    _actor: AuthUser
  ): Promise<Claim> {
    const created = await apiRequest<Claim>("/claims", {
      method: "POST",
      body: JSON.stringify(input),
    });

    for (const file of evidenceFiles) {
      await apiRequest(`/claims/${created.id}/evidence`, {
        method: "POST",
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type || "application/pdf",
          fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
        }),
      });
    }

    return apiRequest<Claim>(`/claims/${created.id}`);
  },

  async decideClaim(
    claimId: string,
    input: ClaimDecisionInput,
    actor: AuthUser
  ): Promise<Claim> {
    if (actor.role !== "claims_officer" && actor.role !== "administrator") {
      throw new Error("Only authorized claims officers can record claim decisions.");
    }
    return apiRequest<Claim>(`/claims/${claimId}/assessment`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async markClaimSettled(claimId: string, actor: AuthUser): Promise<Claim> {
    if (actor.role !== "finance_officer" && actor.role !== "administrator") {
      throw new Error("Only authorized finance officers can release claim settlements.");
    }
    await apiRequest<{ id: string }>("/settlements", {
      method: "POST",
      headers: {
        "Idempotency-Key": `web-stl-${claimId}`,
      },
      body: JSON.stringify({ claimId }),
    });
    return apiRequest<Claim>(`/claims/${claimId}`);
  },

  async getAdminSummary(): Promise<{
    kpis: AdminKpiSummary;
    auditLogs: AuditLogEntry[];
  }> {
    const [policies, quotes, claims, auditLogs] = await Promise.all([
      apiRequest<Policy[]>("/policies").catch(() => []),
      apiRequest<Quote[]>("/quotes").catch(() => []),
      apiRequest<Claim[]>("/claims").catch(() => []),
      apiRequest<AuditLogEntry[]>("/audit-logs").catch(() => []),
    ]);

    const monthlyPremiumVolume = policies.reduce(
      (sum, p) => sum + Math.round((p.annualPremium || 0) / 12),
      0
    );
    const totalClaimed = claims.reduce((sum, c) => sum + (c.claimedAmount || 0), 0);
    const totalAnnualPremium = policies.reduce(
      (sum, p) => sum + (p.annualPremium || 0),
      0
    );

    return {
      kpis: {
        activePolicies: policies.length,
        openQuotes: quotes.filter((q) => q.status !== "bound").length,
        pendingClaims: claims.filter(
          (c) =>
            c.status === "submitted" ||
            c.status === "under_review" ||
            c.status === "completeness_check"
        ).length,
        monthlyPremiumVolume,
        lossRatioPercent:
          totalAnnualPremium > 0
            ? Number(((totalClaimed / totalAnnualPremium) * 100).toFixed(1))
            : 0,
        avgClaimCycleDays: 4.2,
      },
      auditLogs,
    };
  },
};
