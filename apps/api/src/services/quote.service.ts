import crypto from "node:crypto";
import type { PythonEngineClient } from "../modules/integrations/engine.client.js";
import type { InsuranceRepository } from "../repositories/store.js";
import type {
  InsuranceProduct,
  PremiumBreakdown,
  PublicUser,
  QuoteRecord,
} from "../types/domain.js";
import { AppError } from "../utils/errors.js";

function calculateBreakdown(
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

  return {
    basePremium,
    riskAdjustment,
    deductibleCredit,
    taxesAndFees,
    totalAnnualPremium,
    monthlyInstallment: Math.round(totalAnnualPremium / 12),
  };
}

export class QuoteService {
  constructor(
    private readonly repo: InsuranceRepository,
    private readonly engineClient?: PythonEngineClient
  ) {}

  async listProducts(): Promise<InsuranceProduct[]> {
    return this.repo.listProducts();
  }

  async createQuote(
    input: {
      productId: string;
      applicantName: string;
      applicantEmail: string;
      coverageAmount: number;
      deductible: number;
      riskRegion: "low" | "moderate" | "elevated";
      effectiveDate: string;
    },
    actor: PublicUser
  ): Promise<QuoteRecord> {
    const product = await this.repo.findProductById(input.productId);
    if (!product) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Insurance product was not found.");
    }

    if (
      input.coverageAmount < product.minCoverage ||
      input.coverageAmount > product.maxCoverage
    ) {
      throw new AppError(
        400,
        "COVERAGE_OUT_OF_RANGE",
        `Coverage for ${product.name} must be between $${product.minCoverage.toLocaleString()} and $${product.maxCoverage.toLocaleString()}.`
      );
    }

    let breakdown: PremiumBreakdown;
    let ruleVersion = "local-fallback";
    if (this.engineClient) {
      const rated = await this.engineClient.rateQuote({
        product_code: product.code,
        coverage_amount: input.coverageAmount,
        deductible: input.deductible,
        risk_region: input.riskRegion,
      });
      breakdown = rated.breakdown;
      ruleVersion = rated.ruleVersion;
    } else {
      breakdown = calculateBreakdown(
        product,
        input.coverageAmount,
        input.deductible,
        input.riskRegion
      );
    }

    const riskScore =
      input.riskRegion === "low" ? 28 : input.riskRegion === "moderate" ? 56 : 79;

    const existing = await this.repo.listQuotes();
    const quote: QuoteRecord = {
      id: `qt-${crypto.randomUUID()}`,
      quoteNumber: `Q-2026-${String(existing.length + 1001).padStart(4, "0")}`,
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
      createdByUserId: actor.id,
      createdByRole: actor.role,
      createdAt: new Date().toISOString(),
    };

    await this.repo.saveQuote(quote);
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Created quote ${quote.quoteNumber} (ruleVersion=${ruleVersion})`,
      entityType: "quote",
      entityId: quote.id,
      outcome: "success",
    });

    return quote;
  }

  async listQuotes(actor: PublicUser, statusFilter?: string): Promise<QuoteRecord[]> {
    const all = await this.repo.listQuotes();
    const scoped =
      actor.role === "policyholder"
        ? all.filter(
            (q) => q.createdByUserId === actor.id || q.applicantEmail === actor.email
          )
        : all;

    if (!statusFilter) return scoped;
    return scoped.filter((q) => q.status === statusFilter);
  }

  async getQuote(id: string, actor?: PublicUser, requestId?: string): Promise<QuoteRecord> {
    const quote = await this.repo.findQuoteById(id);
    if (!quote) {
      throw new AppError(404, "QUOTE_NOT_FOUND", "Quote was not found.");
    }
    if (
      actor &&
      actor.role === "policyholder" &&
      quote.createdByUserId !== actor.id &&
      quote.applicantEmail !== actor.email
    ) {
      await this.repo.appendAuditLog({
        id: `aud-${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
        actorUserId: actor.id,
        actorRole: actor.role,
        action: `Denied cross-user quote access ${quote.quoteNumber}${requestId ? ` [requestId=${requestId}]` : ""}`,
        entityType: "quote",
        entityId: quote.id,
        outcome: "denied",
      });
      throw new AppError(403, "FORBIDDEN", "You do not have access to this quote.");
    }
    return quote;
  }

  async reviewQuote(
    id: string,
    input: { decision: "approved" | "declined"; notes?: string },
    actor: PublicUser
  ): Promise<QuoteRecord> {
    const quote = await this.getQuote(id);
    if (quote.status === "bound") {
      throw new AppError(409, "QUOTE_ALREADY_BOUND", "Bound quotes cannot be modified.");
    }

    const updated: QuoteRecord = {
      ...quote,
      status: input.decision,
      underwriterNotes:
        input.notes ||
        (input.decision === "approved"
          ? "Approved by underwriting."
          : "Declined by underwriting."),
    };
    await this.repo.saveQuote(updated);
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Reviewed quote ${quote.quoteNumber}: ${input.decision}`,
      entityType: "quote",
      entityId: quote.id,
      outcome: "success",
    });

    return updated;
  }
}
