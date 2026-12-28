import { z } from "zod";
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  isSafeFilename,
  MAX_EVIDENCE_SIZE_KB,
} from "../utils/security.js";

export const userRoleSchema = z.enum([
  "policyholder",
  "agent",
  "underwriter",
  "claims_officer",
  "finance_officer",
  "administrator",
]);

export const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
  role: userRoleSchema.default("policyholder"),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  role: userRoleSchema.optional(),
});

export const createQuoteSchema = z.object({
  productId: z.string().min(1),
  applicantName: z.string().trim().min(2).max(100),
  applicantEmail: z.string().trim().email(),
  coverageAmount: z.coerce.number().min(10000).max(10000000),
  deductible: z.coerce.number().min(250).max(100000),
  riskRegion: z.enum(["low", "moderate", "elevated"]),
  effectiveDate: z.string().min(4),
});

export const reviewQuoteSchema = z.object({
  decision: z.enum(["approved", "declined"]),
  notes: z.string().trim().max(500).optional(),
});

export const issuePolicySchema = z.object({
  quoteId: z.string().min(1),
  holderUserId: z.string().min(1).optional(),
});

export const renewPolicySchema = z.object({
  effectiveDate: z.string().min(4).optional(),
});

export const endorsePolicySchema = z.object({
  reason: z.string().trim().min(5).max(300),
  coverageDelta: z.coerce.number().refine((v) => v !== 0, "Coverage delta cannot be zero."),
  effectiveDate: z.string().min(4),
});

export const submitClaimSchema = z.object({
  policyId: z.string().min(1),
  incidentDate: z.string().min(4),
  incidentType: z.string().trim().min(3).max(80),
  claimedAmount: z.coerce.number().positive().max(5000000),
  description: z.string().trim().min(20).max(1500),
});

export const registerEvidenceSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(isSafeFilename, "Filename contains invalid or unsafe path characters."),
  fileType: z
    .string()
    .trim()
    .refine(
      (mime) => ALLOWED_EVIDENCE_MIME_TYPES.has(mime.toLowerCase()),
      "Unsupported file MIME type. Allowed: application/pdf, image/jpeg, image/png, text/csv."
    ),
  fileSizeKb: z.coerce
    .number()
    .positive()
    .max(MAX_EVIDENCE_SIZE_KB, `File size must not exceed ${MAX_EVIDENCE_SIZE_KB} KB.`),
  checksumSha256: z.string().trim().optional(),
});

export const assessClaimSchema = z.object({
  decision: z.enum(["approved", "rejected", "completeness_check"]),
  approvedAmount: z.coerce.number().min(0).optional(),
  rationale: z.string().trim().min(10).max(500),
});

export const submitAppealSchema = z.object({
  claimId: z.string().min(1),
  reason: z.string().trim().min(10).max(1000),
});

export const assignClaimSchema = z.object({
  assigneeUserId: z.string().trim().min(1),
});

export const reviewAppealSchema = z.object({
  status: z.enum(["upheld", "overturned", "approved", "rejected"]),
  reviewNotes: z.string().trim().min(5).max(500),
  approvedAmount: z.coerce.number().min(0).optional(),
});

export const settleClaimSchema = z.object({
  claimId: z.string().min(1),
  amount: z.coerce.number().positive().optional(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().trim().optional(),
});
