import { Router } from "express";
import type { RequestHandler } from "express";
import type { ClaimService } from "../services/claim.service.js";
import type { PolicyService } from "../services/policy.service.js";
import type { QuoteService } from "../services/quote.service.js";
import type { UserRole } from "../types/domain.js";
import { paginate, sendSuccess } from "../utils/response.js";
import {
  assessClaimSchema,
  assignClaimSchema,
  createQuoteSchema,
  endorsePolicySchema,
  issuePolicySchema,
  paginationQuerySchema,
  registerEvidenceSchema,
  renewPolicySchema,
  reviewAppealSchema,
  reviewQuoteSchema,
  settleClaimSchema,
  submitAppealSchema,
  submitClaimSchema,
} from "../validators/schemas.js";

export function createInsuranceRouter(deps: {
  quoteService: QuoteService;
  policyService: PolicyService;
  claimService: ClaimService;
  listAuditLogs: () => Promise<import("../types/domain.js").AuditLogRecord[]>;
  requireAuth: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const {
    quoteService,
    policyService,
    claimService,
    listAuditLogs,
    requireAuth,
    requireRole,
  } = deps;

  // Products (public catalog)
  router.get("/products", async (req, res, next) => {
    try {
      const products = await quoteService.listProducts();
      sendSuccess(res, req, 200, products);
    } catch (err) {
      next(err);
    }
  });

  // Quotes
  router.post("/quotes", requireAuth, async (req, res, next) => {
    try {
      const input = createQuoteSchema.parse(req.body);
      const quote = await quoteService.createQuote(input, req.authUser!);
      sendSuccess(res, req, 201, quote);
    } catch (err) {
      next(err);
    }
  });

  router.get("/quotes", requireAuth, async (req, res, next) => {
    try {
      const query = paginationQuerySchema.parse(req.query);
      const quotes = await quoteService.listQuotes(req.authUser!, query.status);
      const paged = paginate(quotes, query.page, query.limit);
      sendSuccess(res, req, 200, paged.items, paged.meta);
    } catch (err) {
      next(err);
    }
  });

  router.get("/quotes/:id", requireAuth, async (req, res, next) => {
    try {
      const quote = await quoteService.getQuote(
        String(req.params.id),
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 200, quote);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/quotes/:id/review",
    requireAuth,
    requireRole("underwriter", "administrator"),
    async (req, res, next) => {
      try {
        const input = reviewQuoteSchema.parse(req.body);
        const quote = await quoteService.reviewQuote(
          String(req.params.id),
          input,
          req.authUser!
        );
        sendSuccess(res, req, 200, quote);
      } catch (err) {
        next(err);
      }
    }
  );

  // Policies
  router.post(
    "/policies",
    requireAuth,
    requireRole("agent", "underwriter", "administrator"),
    async (req, res, next) => {
      try {
        const input = issuePolicySchema.parse(req.body);
        const policy = await policyService.issueFromQuote(input, req.authUser!);
        sendSuccess(res, req, 201, policy);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get("/policies", requireAuth, async (req, res, next) => {
    try {
      const query = paginationQuerySchema.parse(req.query);
      const policies = await policyService.listPolicies(req.authUser!, query.status);
      const paged = paginate(policies, query.page, query.limit);
      sendSuccess(res, req, 200, paged.items, paged.meta);
    } catch (err) {
      next(err);
    }
  });

  router.get("/policies/:id", requireAuth, async (req, res, next) => {
    try {
      const policy = await policyService.getPolicy(
        String(req.params.id),
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 200, policy);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/policies/:id/renew",
    requireAuth,
    requireRole("agent", "underwriter", "administrator"),
    async (req, res, next) => {
      try {
        const input = renewPolicySchema.parse(req.body ?? {});
        const policy = await policyService.renewPolicy(
          String(req.params.id),
          input,
          req.authUser!
        );
        sendSuccess(res, req, 200, policy);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/policies/:id/endorsements",
    requireAuth,
    requireRole("agent", "underwriter", "administrator"),
    async (req, res, next) => {
      try {
        const input = endorsePolicySchema.parse(req.body);
        const policy = await policyService.endorsePolicy(
          String(req.params.id),
          input,
          req.authUser!
        );
        sendSuccess(res, req, 201, policy);
      } catch (err) {
        next(err);
      }
    }
  );

  // Claims & Evidence & Assessments
  router.post("/claims", requireAuth, async (req, res, next) => {
    try {
      const input = submitClaimSchema.parse(req.body);
      const claim = await claimService.submitClaim(input, req.authUser!);
      sendSuccess(res, req, 201, claim);
    } catch (err) {
      next(err);
    }
  });

  router.get("/claims", requireAuth, async (req, res, next) => {
    try {
      const query = paginationQuerySchema.parse(req.query);
      const claims = await claimService.listClaims(req.authUser!, query.status);
      const paged = paginate(claims, query.page, query.limit);
      sendSuccess(res, req, 200, paged.items, paged.meta);
    } catch (err) {
      next(err);
    }
  });

  router.get("/claims/:id", requireAuth, async (req, res, next) => {
    try {
      const claim = await claimService.getClaim(
        String(req.params.id),
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 200, claim);
    } catch (err) {
      next(err);
    }
  });

  router.get("/claims/:id/evidence", requireAuth, async (req, res, next) => {
    try {
      const evidence = await claimService.getClaimEvidence(
        String(req.params.id),
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 200, evidence);
    } catch (err) {
      next(err);
    }
  });

  router.post("/claims/:id/evidence", requireAuth, async (req, res, next) => {
    try {
      const input = registerEvidenceSchema.parse(req.body);
      const evidence = await claimService.registerEvidence(
        String(req.params.id),
        input,
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 201, evidence);
    } catch (err) {
      next(err);
    }
  });

  router.post("/claims/:id/completeness-check", requireAuth, async (req, res, next) => {
    try {
      const claim = await claimService.runCompletenessCheck(
        String(req.params.id),
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 200, claim);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/claims/:id/assign",
    requireAuth,
    requireRole("claims_officer", "administrator"),
    async (req, res, next) => {
      try {
        const input = assignClaimSchema.parse(req.body);
        const claim = await claimService.assignClaim(
          String(req.params.id),
          input.assigneeUserId,
          req.authUser!,
          req.requestId
        );
        sendSuccess(res, req, 200, claim);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/claims/:id/assessment",
    requireAuth,
    requireRole("claims_officer", "administrator"),
    async (req, res, next) => {
      try {
        const input = assessClaimSchema.parse(req.body);
        const claim = await claimService.assessClaim(
          String(req.params.id),
          input,
          req.authUser!,
          req.requestId
        );
        sendSuccess(res, req, 200, claim);
      } catch (err) {
        next(err);
      }
    }
  );

  // Appeals
  router.post("/appeals", requireAuth, async (req, res, next) => {
    try {
      const input = submitAppealSchema.parse(req.body);
      const appeal = await claimService.submitAppeal(
        input,
        req.authUser!,
        req.requestId
      );
      sendSuccess(res, req, 201, appeal);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/appeals/:id/review",
    requireAuth,
    requireRole("claims_officer", "administrator"),
    async (req, res, next) => {
      try {
        const input = reviewAppealSchema.parse(req.body);
        const appeal = await claimService.reviewAppeal(
          String(req.params.id),
          input,
          req.authUser!,
          req.requestId
        );
        sendSuccess(res, req, 200, appeal);
      } catch (err) {
        next(err);
      }
    }
  );

  // Settlements (idempotent payout release)
  router.post(
    "/settlements",
    requireAuth,
    requireRole("finance_officer", "administrator"),
    async (req, res, next) => {
      try {
        const input = settleClaimSchema.parse(req.body);
        const idempotencyKey = req.header("idempotency-key");
        const settlement = await claimService.settleClaim(
          input,
          idempotencyKey,
          req.authUser!,
          req.requestId
        );
        sendSuccess(res, req, 201, settlement);
      } catch (err) {
        next(err);
      }
    }
  );

  // Audit Logs (Administrator only)
  router.get(
    "/audit-logs",
    requireAuth,
    requireRole("administrator"),
    async (req, res, next) => {
      try {
        const query = paginationQuerySchema.parse(req.query);
        const logs = await listAuditLogs();
        const paged = paginate(logs, query.page, query.limit);
        sendSuccess(res, req, 200, paged.items, paged.meta);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
