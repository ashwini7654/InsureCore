import crypto from "node:crypto";

export type IdentityStatus = "verified" | "pending" | "failed";

export interface IdentityCheckResult {
  verificationId: string;
  subjectEmail: string;
  status: IdentityStatus;
  checkedAt: string;
  mode: "mock";
}

export class IdentityVerificationMockAdapter {
  private readonly checks: IdentityCheckResult[] = [];

  verifySyntheticIdentity(subjectEmail: string): IdentityCheckResult {
    const normalized = subjectEmail.trim().toLowerCase();
    let status: IdentityStatus = "verified";
    if (normalized.startsWith("pending@") || normalized.includes("+pending@")) {
      status = "pending";
    } else if (normalized.startsWith("fail@") || normalized.includes("+fail@")) {
      status = "failed";
    }

    const result: IdentityCheckResult = {
      verificationId: `kyc-mock-${crypto.randomUUID()}`,
      subjectEmail: normalized,
      status,
      checkedAt: new Date().toISOString(),
      mode: "mock",
    };
    this.checks.push(result);
    return result;
  }

  getStats() {
    return {
      mode: "mock" as const,
      checksCount: this.checks.length,
    };
  }
}
