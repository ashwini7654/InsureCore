import crypto from "node:crypto";
import type { InsuranceRepository } from "../repositories/store.js";
import type { UserRole } from "../types/domain.js";

export const ALLOWED_EVIDENCE_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "text/csv",
]);

export const MAX_EVIDENCE_SIZE_KB = 10240;

/**
 * Rejects path traversal, directory separators, null bytes, and control characters.
 */
export function isSafeFilename(fileName: string): boolean {
  if (!fileName || fileName.length > 200) return false;
  if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return false;
  }
  return /^[a-zA-Z0-9._\- ]+$/.test(fileName);
}

const SENSITIVE_KEY_PATTERN = /(password|secret|token|hash|cookie|authorization)/i;

/**
 * Recursively redacts sensitive fields from objects before logging or serialization.
 */
export function redactSensitiveFields<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveFields(item)) as unknown as T;
  }
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      out[key] = redactSensitiveFields(val);
    }
    return out as T;
  }
  return input;
}

export async function recordSecurityAudit(
  repo: InsuranceRepository,
  params: {
    actorUserId: string;
    actorRole: UserRole | "anonymous";
    action: string;
    entityType: string;
    entityId: string;
    outcome: "success" | "denied";
    requestId?: string;
  }
): Promise<void> {
  const suffix = params.requestId ? ` [requestId=${params.requestId}]` : "";
  await repo.appendAuditLog({
    id: `aud-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    actorUserId: params.actorUserId,
    actorRole: params.actorRole === "anonymous" ? "policyholder" : params.actorRole,
    action: `${params.action}${suffix}`,
    entityType: params.entityType,
    entityId: params.entityId,
    outcome: params.outcome,
  });
}
