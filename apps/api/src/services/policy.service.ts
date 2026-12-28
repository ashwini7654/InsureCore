import crypto from "node:crypto";
import type { InsuranceRepository } from "../repositories/store.js";
import type { PolicyRecord, PublicUser } from "../types/domain.js";
import { AppError } from "../utils/errors.js";

function addOneYear(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) {
    return new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
  }
  date.setFullYear(date.getFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

export class PolicyService {
  constructor(private readonly repo: InsuranceRepository) {}

  async issueFromQuote(
    input: { quoteId: string; holderUserId?: string },
    actor: PublicUser
  ): Promise<PolicyRecord> {
    const quote = await this.repo.findQuoteById(input.quoteId);
    if (!quote) {
      throw new AppError(404, "QUOTE_NOT_FOUND", "Quote was not found.");
    }

    if (quote.status === "bound") {
      throw new AppError(409, "QUOTE_ALREADY_BOUND", "A policy has already been issued for this quote.");
    }

    if (quote.status !== "quoted" && quote.status !== "approved") {
      throw new AppError(
        409,
        "QUOTE_NOT_ELIGIBLE",
        "Quote must be quoted or approved by underwriting before policy issuance."
      );
    }

    const product = await this.repo.findProductById(quote.productId);
    if (!product) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Associated product was not found.");
    }

    const existingPolicies = await this.repo.listPolicies();
    const policy: PolicyRecord = {
      id: `pol-${crypto.randomUUID()}`,
      policyNumber: `POL-2026-${String(existingPolicies.length + 5001).padStart(4, "0")}`,
      quoteId: quote.id,
      productId: product.id,
      productName: product.name,
      category: product.category,
      holderUserId: input.holderUserId || quote.createdByUserId,
      holderName: quote.applicantName,
      holderEmail: quote.applicantEmail,
      coverageAmount: quote.coverageAmount,
      deductible: quote.deductible,
      annualPremium: quote.breakdown.totalAnnualPremium,
      effectiveDate: quote.effectiveDate,
      expiryDate: addOneYear(quote.effectiveDate),
      status: "active",
      endorsements: [],
      createdAt: new Date().toISOString(),
    };

    await this.repo.savePolicy(policy);
    await this.repo.saveQuote({ ...quote, status: "bound" });
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Issued policy ${policy.policyNumber} from quote ${quote.quoteNumber}`,
      entityType: "policy",
      entityId: policy.id,
      outcome: "success",
    });

    return policy;
  }

  async listPolicies(actor: PublicUser, statusFilter?: string): Promise<PolicyRecord[]> {
    const all = await this.repo.listPolicies();
    const scoped =
      actor.role === "policyholder"
        ? all.filter((p) => p.holderUserId === actor.id || p.holderEmail === actor.email)
        : all;

    if (!statusFilter) return scoped;
    return scoped.filter((p) => p.status === statusFilter);
  }

  async getPolicy(id: string, actor: PublicUser, requestId?: string): Promise<PolicyRecord> {
    const policy = await this.repo.findPolicyById(id);
    if (!policy) {
      throw new AppError(404, "POLICY_NOT_FOUND", "Policy was not found.");
    }
    if (
      actor.role === "policyholder" &&
      policy.holderUserId !== actor.id &&
      policy.holderEmail !== actor.email
    ) {
      await this.repo.appendAuditLog({
        id: `aud-${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
        actorUserId: actor.id,
        actorRole: actor.role,
        action: `Denied cross-user policy access ${policy.policyNumber}${requestId ? ` [requestId=${requestId}]` : ""}`,
        entityType: "policy",
        entityId: policy.id,
        outcome: "denied",
      });
      throw new AppError(403, "FORBIDDEN", "You do not have access to this policy.");
    }
    return policy;
  }

  async renewPolicy(
    id: string,
    input: { effectiveDate?: string },
    actor: PublicUser
  ): Promise<PolicyRecord> {
    const policy = await this.getPolicy(id, actor);
    if (policy.status === "cancelled") {
      throw new AppError(409, "POLICY_CANCELLED", "Cancelled policies cannot be renewed.");
    }

    const nextEffective = input.effectiveDate || policy.expiryDate;
    const renewed: PolicyRecord = {
      ...policy,
      effectiveDate: nextEffective,
      expiryDate: addOneYear(nextEffective),
      status: "active",
    };

    await this.repo.savePolicy(renewed);
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Renewed policy ${policy.policyNumber}`,
      entityType: "policy",
      entityId: policy.id,
      outcome: "success",
    });

    return renewed;
  }

  async endorsePolicy(
    id: string,
    input: { reason: string; coverageDelta: number; effectiveDate: string },
    actor: PublicUser
  ): Promise<PolicyRecord> {
    const policy = await this.getPolicy(id, actor);
    if (policy.status === "cancelled" || policy.status === "expired") {
      throw new AppError(409, "POLICY_INACTIVE", "Only active policies can be endorsed.");
    }

    const nextCoverage = policy.coverageAmount + input.coverageDelta;
    if (nextCoverage < 10000) {
      throw new AppError(400, "INVALID_COVERAGE", "Resulting coverage cannot be below $10,000.");
    }

    const endorsed: PolicyRecord = {
      ...policy,
      coverageAmount: nextCoverage,
      status: "endorsed",
      endorsements: [
        ...policy.endorsements,
        {
          id: `end-${crypto.randomUUID()}`,
          policyId: policy.id,
          reason: input.reason,
          coverageDelta: input.coverageDelta,
          effectiveDate: input.effectiveDate,
          createdByUserId: actor.id,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    await this.repo.savePolicy(endorsed);
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Endorsed policy ${policy.policyNumber} (${input.coverageDelta >= 0 ? "+" : ""}${input.coverageDelta})`,
      entityType: "policy",
      entityId: policy.id,
      outcome: "success",
    });

    return endorsed;
  }
}
