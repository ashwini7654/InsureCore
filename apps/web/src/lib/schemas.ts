import { z } from "zod";

export const userRoleEnum = z.enum([
  "policyholder",
  "agent",
  "underwriter",
  "claims_officer",
  "finance_officer",
  "administrator",
]);

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid work or personal email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password must not exceed 128 characters."),
  role: userRoleEnum.optional(),
});

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(80, "Full name must not exceed 80 characters."),
    email: z.string().trim().email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
      .regex(/[0-9]/, "Password must include at least one number."),
    confirmPassword: z.string(),
    role: userRoleEnum,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const quoteRequestSchema = z.object({
  productId: z.string().min(1, "Please select an insurance product."),
  applicantName: z
    .string()
    .trim()
    .min(2, "Applicant name must be at least 2 characters.")
    .max(100, "Applicant name is too long."),
  applicantEmail: z.string().trim().email("Please enter a valid applicant email."),
  coverageAmount: z.coerce
    .number()
    .min(10000, "Minimum coverage amount is $10,000.")
    .max(10000000, "Maximum coverage amount is $10,000,000."),
  deductible: z.coerce
    .number()
    .min(250, "Minimum deductible is $250.")
    .max(100000, "Maximum deductible is $100,000."),
  riskRegion: z.enum(["low", "moderate", "elevated"]),
  effectiveDate: z.string().min(1, "Please choose a policy effective date."),
});

export const claimSubmissionSchema = z.object({
  policyId: z.string().min(1, "Please select a covered policy."),
  incidentDate: z.string().min(1, "Please provide the date of the incident."),
  incidentType: z
    .string()
    .trim()
    .min(3, "Incident type must be at least 3 characters.")
    .max(80, "Incident type must not exceed 80 characters."),
  claimedAmount: z.coerce
    .number()
    .positive("Claimed amount must be greater than zero.")
    .max(5000000, "Claimed amount exceeds single-claim online limit."),
  description: z
    .string()
    .trim()
    .min(20, "Please provide at least 20 characters describing what happened.")
    .max(1500, "Description must not exceed 1,500 characters."),
});

export const claimDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected", "completeness_check"]),
  approvedAmount: z.coerce.number().min(0, "Approved amount cannot be negative.").optional(),
  rationale: z
    .string()
    .trim()
    .min(10, "Please provide a clear decision rationale (at least 10 characters).")
    .max(500, "Rationale must not exceed 500 characters."),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type QuoteRequestInput = z.infer<typeof quoteRequestSchema>;
export type ClaimSubmissionInput = z.infer<typeof claimSubmissionSchema>;
export type ClaimDecisionInput = z.infer<typeof claimDecisionSchema>;
