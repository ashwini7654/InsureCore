import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { UserRole } from "../types/domain.js";
import { sendSuccess } from "../utils/response.js";
import type { IdentityVerificationMockAdapter } from "../modules/integrations/identity.adapter.js";
import type { NotificationSandboxAdapter } from "../modules/integrations/notification.adapter.js";
import type { PaymentSandboxAdapter } from "../modules/integrations/payment.adapter.js";
import type { ObjectStorageSandboxAdapter } from "../modules/integrations/storage.adapter.js";
import type { WebhookService } from "../modules/integrations/webhook.service.js";

const webhookPayloadSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  eventType: z.string().trim().min(1).max(80),
  entityId: z.string().trim().min(1).max(128),
  status: z.string().trim().min(1).max(64),
});

export function createIntegrationsRouter(deps: {
  webhookService: WebhookService;
  paymentAdapter: PaymentSandboxAdapter;
  storageAdapter: ObjectStorageSandboxAdapter;
  identityAdapter: IdentityVerificationMockAdapter;
  notificationAdapter: NotificationSandboxAdapter;
  requireAuth: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const {
    webhookService,
    paymentAdapter,
    storageAdapter,
    identityAdapter,
    notificationAdapter,
    requireAuth,
    requireRole,
  } = deps;

  const handleWebhook = (
    req: Parameters<RequestHandler>[0],
    res: Parameters<RequestHandler>[1],
    next: Parameters<RequestHandler>[2]
  ) => {
    try {
      const signatureHeader = req.header("x-webhook-signature");
      const rawBody = JSON.stringify(req.body ?? {});
      webhookService.verifySignature({ signatureHeader, rawBody });

      const payload = webhookPayloadSchema.parse(req.body);
      const outcome = webhookService.processIdempotentEvent(payload);
      sendSuccess(res, req, 200, outcome);
    } catch (err) {
      next(err);
    }
  };

  router.post("/webhooks/payments", handleWebhook);
  router.post("/webhooks/kyc", handleWebhook);

  router.get(
    "/integrations/status",
    requireAuth,
    requireRole("administrator"),
    (req, res) => {
      sendSuccess(res, req, 200, {
        payment: paymentAdapter.getStats(),
        storage: storageAdapter.getStats(),
        identity: identityAdapter.getStats(),
        notifications: notificationAdapter.getStats(),
        webhooks: {
          mode: "sandbox",
          processedEventsCount: webhookService.getProcessedCount(),
        },
      });
    }
  );

  return router;
}
