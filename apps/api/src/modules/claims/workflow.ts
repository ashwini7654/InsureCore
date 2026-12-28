import type { ClaimRecord, ClaimStatus, PolicyRecord } from "../../types/domain.js";
import { AppError } from "../../utils/errors.js";

export const ALLOWED_CLAIM_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  submitted: ["completeness_check", "under_review"],
  completeness_check: ["under_review"],
  under_review: ["approved", "rejected", "completeness_check"],
  rejected: ["appealed"],
  appealed: ["under_review", "approved", "rejected"],
  approved: ["settled"],
  settled: [],
};

export function isTransitionAllowed(from: ClaimStatus, to: ClaimStatus): boolean {
  return ALLOWED_CLAIM_TRANSITIONS[from].includes(to);
}

export function assertTransitionAllowed(from: ClaimStatus, to: ClaimStatus): void {
  if (!isTransitionAllowed(from, to)) {
    throw new AppError(
      409,
      "INVALID_CLAIM_TRANSITION",
      `Illegal claim state transition from '${from}' to '${to}'.`
    );
  }
}

export interface CompletenessResult {
  complete: boolean;
  missingItems: string[];
}

export function evaluateClaimCompleteness(
  claim: ClaimRecord,
  policy: PolicyRecord | undefined
): CompletenessResult {
  const missingItems: string[] = [];

  if (!policy) {
    missingItems.push("Covered policy record could not be found.");
  } else {
    if (policy.status !== "active" && policy.status !== "endorsed") {
      missingItems.push(`Policy status is '${policy.status}'; must be 'active' or 'endorsed'.`);
    }
    if (claim.incidentDate < policy.effectiveDate || claim.incidentDate > policy.expiryDate) {
      missingItems.push(
        `Incident date (${claim.incidentDate}) is outside policy effective range (${policy.effectiveDate} to ${policy.expiryDate}).`
      );
    }
  }

  if (!claim.description || claim.description.trim().length < 20) {
    missingItems.push("Incident description must be at least 20 characters.");
  }

  if (!claim.claimedAmount || claim.claimedAmount <= 0) {
    missingItems.push("Claimed amount must be greater than zero.");
  }

  if (!claim.evidence || claim.evidence.length === 0) {
    missingItems.push("At least one supporting evidence document is required.");
  }

  return {
    complete: missingItems.length === 0,
    missingItems,
  };
}
