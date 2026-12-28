import crypto from "node:crypto";
import type { InsuranceRepository } from "../repositories/store.js";
import type {
  AppealRecord,
  ClaimEvidenceRecord,
  ClaimRecord,
  PublicUser,
  SettlementRecord,
} from "../types/domain.js";
import { AppError } from "../utils/errors.js";

export class ClaimService {
  constructor(private readonly repo: InsuranceRepository) {}

  async submitClaim(
    input: {
      policyId: string;
      incidentDate: string;
      incidentType: string;
      claimedAmount: number;
      description: string;
    },
    actor: PublicUser
  ): Promise<ClaimRecord> {
    const policy = await this.repo.findPolicyById(input.policyId);
    if (!policy) {
      throw new AppError(404, "POLICY_NOT_FOUND", "Covered policy was not found.");
    }

    if (
      actor.role === "policyholder" &&
      policy.holderUserId !== actor.id &&
      policy.holderEmail !== actor.email
    ) {
      throw new AppError(403, "FORBIDDEN", "You can only file claims against your own policy.");
    }

    if (policy.status === "cancelled" || policy.status === "expired") {
      throw new AppError(409, "POLICY_INACTIVE", "Cannot submit a claim on an inactive policy.");
    }

    const existingClaims = await this.repo.listClaims();
    const claim: ClaimRecord = {
      id: `clm-${crypto.randomUUID()}`,
      claimNumber: `CLM-2026-${String(existingClaims.length + 7001).padStart(4, "0")}`,
      policyId: policy.id,
      policyNumber: policy.policyNumber,
      holderUserId: policy.holderUserId,
      holderName: policy.holderName,
      incidentDate: input.incidentDate,
      incidentType: input.incidentType,
      claimedAmount: input.claimedAmount,
      description: input.description,
      status: "submitted",
      evidence: [],
      submittedAt: new Date().toISOString(),
    };

    await this.repo.saveClaim(claim);
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Submitted claim ${claim.claimNumber}`,
      entityType: "claim",
      entityId: claim.id,
      outcome: "success",
    });

    return claim;
  }

  async listClaims(actor: PublicUser, statusFilter?: string): Promise<ClaimRecord[]> {
    const all = await this.repo.listClaims();
    const scoped =
      actor.role === "policyholder"
        ? all.filter((c) => c.holderUserId === actor.id)
        : all;

    if (!statusFilter) return scoped;
    return scoped.filter((c) => c.status === statusFilter);
  }

  async getClaim(id: string, actor: PublicUser, requestId?: string): Promise<ClaimRecord> {
    const claim = await this.repo.findClaimById(id);
    if (!claim) {
      throw new AppError(404, "CLAIM_NOT_FOUND", "Claim was not found.");
    }
    if (actor.role === "policyholder" && claim.holderUserId !== actor.id) {
      await this.repo.appendAuditLog({
        id: `aud-${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
        actorUserId: actor.id,
        actorRole: actor.role,
        action: `Denied cross-user claim access ${claim.claimNumber}${requestId ? ` [requestId=${requestId}]` : ""}`,
        entityType: "claim",
        entityId: claim.id,
        outcome: "denied",
      });
      throw new AppError(403, "FORBIDDEN", "You do not have access to this claim.");
    }
    return claim;
  }

  async getClaimEvidence(
    claimId: string,
    actor: PublicUser,
    requestId?: string
  ): Promise<ClaimEvidenceRecord[]> {
    const claim = await this.getClaim(claimId, actor, requestId);
    const allowedDocumentRoles = new Set([
      "policyholder",
      "claims_officer",
      "underwriter",
      "finance_officer",
      "administrator",
    ]);

    if (!allowedDocumentRoles.has(actor.role)) {
      await this.repo.appendAuditLog({
        id: `aud-${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
        actorUserId: actor.id,
        actorRole: actor.role,
        action: `Denied claim evidence access for ${claim.claimNumber}${requestId ? ` [requestId=${requestId}]` : ""}`,
        entityType: "claim_document",
        entityId: claim.id,
        outcome: "denied",
      });
      throw new AppError(
        403,
        "FORBIDDEN",
        "Your role is not permitted to access claim evidence documents."
      );
    }

    return claim.evidence;
  }

  async registerEvidence(
    claimId: string,
    input: {
      fileName: string;
      fileType: string;
      fileSizeKb: number;
      checksumSha256?: string;
    },
    actor: PublicUser,
    requestId?: string
  ): Promise<ClaimEvidenceRecord> {
    const claim = await this.getClaim(claimId, actor, requestId);
    if (
      actor.role !== "policyholder" &&
      actor.role !== "claims_officer" &&
      actor.role !== "administrator"
    ) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Only the owning policyholder or claims staff can upload claim evidence."
      );
    }

    const evidence: ClaimEvidenceRecord = {
      id: `ev-${crypto.randomUUID()}`,
      claimId: claim.id,
      fileName: input.fileName,
      fileType: input.fileType,
      fileSizeKb: input.fileSizeKb,
      checksumSha256: input.checksumSha256,
      uploadedByUserId: actor.id,
      uploadedAt: new Date().toISOString(),
      verified: true,
    };

    const nextStatus = claim.status === "submitted" ? "under_review" : claim.status;
    await this.repo.saveClaim({
      ...claim,
      status: nextStatus,
      evidence: [...claim.evidence, evidence],
    });

    return evidence;
  }

  async assessClaim(
    claimId: string,
    input: {
      decision: "approved" | "rejected" | "completeness_check";
      approvedAmount?: number;
      rationale: string;
    },
    actor: PublicUser
  ): Promise<ClaimRecord> {
    const claim = await this.repo.findClaimById(claimId);
    if (!claim) {
      throw new AppError(404, "CLAIM_NOT_FOUND", "Claim was not found.");
    }

    if (claim.status === "approved" || claim.status === "settled") {
      throw new AppError(
        409,
        "DUPLICATE_CLAIM_APPROVAL",
        "Claim has already been approved or settled and cannot be approved again."
      );
    }

    const approvedAmount =
      input.decision === "approved"
        ? input.approvedAmount ?? claim.claimedAmount
        : undefined;

    const updated: ClaimRecord = {
      ...claim,
      status: input.decision,
      approvedAmount,
      assessment: {
        id: `asm-${crypto.randomUUID()}`,
        claimId: claim.id,
        decision: input.decision,
        approvedAmount,
        rationale: input.rationale,
        assessedByUserId: actor.id,
        assessedAt: new Date().toISOString(),
      },
    };

    await this.repo.saveClaim(updated);
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Assessed claim ${claim.claimNumber}: ${input.decision}`,
      entityType: "claim",
      entityId: claim.id,
      outcome: "success",
    });

    return updated;
  }

  async submitAppeal(
    input: { claimId: string; reason: string },
    actor: PublicUser
  ): Promise<AppealRecord> {
    const claim = await this.getClaim(input.claimId, actor);
    if (claim.status !== "rejected") {
      throw new AppError(
        409,
        "APPEAL_NOT_ELIGIBLE",
        "Only rejected claims can be appealed."
      );
    }

    const now = new Date().toISOString();
    const appeal: AppealRecord = {
      id: `apl-${crypto.randomUUID()}`,
      claimId: claim.id,
      reason: input.reason,
      status: "submitted",
      submittedByUserId: actor.id,
      createdAt: now,
      updatedAt: now,
    };

    await this.repo.saveAppeal(appeal);
    await this.repo.saveClaim({ ...claim, status: "appealed" });
    return appeal;
  }

  async reviewAppeal(
    appealId: string,
    input: { status: "upheld" | "overturned"; reviewNotes: string },
    actor: PublicUser
  ): Promise<AppealRecord> {
    const appeal = await this.repo.findAppealById(appealId);
    if (!appeal) {
      throw new AppError(404, "APPEAL_NOT_FOUND", "Appeal was not found.");
    }
    if (appeal.status !== "submitted") {
      throw new AppError(409, "APPEAL_ALREADY_REVIEWED", "Appeal has already been reviewed.");
    }

    const updated: AppealRecord = {
      ...appeal,
      status: input.status,
      reviewedByUserId: actor.id,
      reviewNotes: input.reviewNotes,
      updatedAt: new Date().toISOString(),
    };
    await this.repo.saveAppeal(updated);

    const claim = await this.repo.findClaimById(appeal.claimId);
    if (claim) {
      await this.repo.saveClaim({
        ...claim,
        status: input.status === "overturned" ? "under_review" : "rejected",
      });
    }

    return updated;
  }

  async settleClaim(
    input: { claimId: string; amount?: number },
    idempotencyKey: string | undefined,
    actor: PublicUser
  ): Promise<SettlementRecord> {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new AppError(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "An Idempotency-Key header is required for settlement payouts."
      );
    }

    const existingByKey = await this.repo.findSettlementByIdempotencyKey(idempotencyKey);
    if (existingByKey) {
      if (existingByKey.claimId !== input.claimId) {
        throw new AppError(
          409,
          "IDEMPOTENCY_KEY_CONFLICT",
          "Idempotency-Key was already used for a different claim."
        );
      }
      return existingByKey;
    }

    const existingForClaim = await this.repo.findSettlementByClaimId(input.claimId);
    if (existingForClaim) {
      throw new AppError(
        409,
        "DUPLICATE_SETTLEMENT",
        "A settlement payout has already been recorded for this claim."
      );
    }

    const claim = await this.repo.findClaimById(input.claimId);
    if (!claim) {
      throw new AppError(404, "CLAIM_NOT_FOUND", "Claim was not found.");
    }

    if (claim.status !== "approved") {
      throw new AppError(
        409,
        "CLAIM_NOT_APPROVED",
        "Only approved claims can be settled."
      );
    }

    const payoutAmount = input.amount ?? claim.approvedAmount ?? claim.claimedAmount;
    const settlement: SettlementRecord = {
      id: `stl-${crypto.randomUUID()}`,
      claimId: claim.id,
      amount: payoutAmount,
      status: "paid",
      idempotencyKey,
      authorizedByUserId: actor.id,
      paidAt: new Date().toISOString(),
    };

    await this.repo.saveSettlement(settlement);
    await this.repo.saveClaim({ ...claim, status: "settled" });
    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `Settled claim ${claim.claimNumber} ($${payoutAmount})`,
      entityType: "settlement",
      entityId: settlement.id,
      outcome: "success",
    });

    return settlement;
  }
}
