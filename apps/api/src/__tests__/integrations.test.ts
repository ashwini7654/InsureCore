import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadConfig } from "../config/env.js";
import { IdentityVerificationMockAdapter } from "../modules/integrations/identity.adapter.js";
import { NotificationSandboxAdapter } from "../modules/integrations/notification.adapter.js";
import {
  PaymentSandboxAdapter,
  TransientGatewayError,
} from "../modules/integrations/payment.adapter.js";
import { ObjectStorageSandboxAdapter } from "../modules/integrations/storage.adapter.js";
import { signWebhookPayload } from "../modules/integrations/webhook.service.js";

describe("Insurance Integrations (Webhooks, Payment Sandbox, Storage, Identity, Notifications)", () => {
  it("verifies valid HMAC-SHA256 webhook signatures and enforces idempotent event processing", async () => {
    const config = { ...loadConfig(), webhookSecret: "test-webhook-secret-key" };
    const { app } = createApp({ config });

    const payload = {
      eventId: "evt-pay-001",
      eventType: "payment.settled",
      entityId: "stl-101",
      status: "paid",
    };
    const rawBody = JSON.stringify(payload);
    const sig = signWebhookPayload(config.webhookSecret, rawBody);

    // First delivery -> processed: true
    const first = await request(app)
      .post("/api/v1/webhooks/payments")
      .set("X-Webhook-Signature", sig)
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.data.processed).toBe(true);
    expect(first.body.data.duplicate).toBe(false);

    // Duplicate delivery -> 200 OK with duplicate: true, processed: false
    const duplicate = await request(app)
      .post("/api/v1/webhooks/payments")
      .set("X-Webhook-Signature", sig)
      .send(payload);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.processed).toBe(false);
    expect(duplicate.body.data.duplicate).toBe(true);
  });

  it("rejects missing, tampered, or expired webhook signatures with 401 Unauthorized", async () => {
    const config = { ...loadConfig(), webhookSecret: "test-webhook-secret-key" };
    const { app } = createApp({ config });

    const payload = {
      eventId: "evt-kyc-001",
      eventType: "kyc.verified",
      entityId: "usr-101",
      status: "verified",
    };
    const rawBody = JSON.stringify(payload);

    // Missing signature -> 401
    const missing = await request(app).post("/api/v1/webhooks/kyc").send(payload);
    expect(missing.status).toBe(401);

    // Tampered signature -> 401
    const tampered = await request(app)
      .post("/api/v1/webhooks/kyc")
      .set("X-Webhook-Signature", "t=9999999999,v1=deadbeef")
      .send(payload);
    expect(tampered.status).toBe(401);

    // Expired signature (10 minutes ago) -> 401
    const expiredTs = Math.floor(Date.now() / 1000) - 600;
    const expiredSig = signWebhookPayload(config.webhookSecret, rawBody, expiredTs);
    const expired = await request(app)
      .post("/api/v1/webhooks/kyc")
      .set("X-Webhook-Signature", expiredSig)
      .send(payload);
    expect(expired.status).toBe(401);
  });

  it("retries transient payment sandbox timeouts with bounded backoff and enforces idempotency", async () => {
    let calls = 0;
    const adapter = new PaymentSandboxAdapter({
      maxRetries: 2,
      baseBackoffMs: 5,
      executor: async () => {
        calls += 1;
        if (calls < 2) {
          throw new TransientGatewayError("Simulated transient 503");
        }
        return { transactionId: "tx-retry-ok", status: "paid" };
      },
    });

    const result = await adapter.initiatePayout({
      claimId: "clm-101",
      amount: 1400,
      idempotencyKey: "idem-tx-1",
    });

    expect(result.transactionId).toBe("tx-retry-ok");
    expect(result.attempts).toBe(2);
    expect(calls).toBe(2);

    // Replaying same idempotencyKey returns cached result without calling executor again
    const replay = await adapter.initiatePayout({
      claimId: "clm-101",
      amount: 1400,
      idempotencyKey: "idem-tx-1",
    });
    expect(replay.transactionId).toBe("tx-retry-ok");
    expect(calls).toBe(2);
  });

  it("generates/verifies signed object storage tokens, blocks path traversal, and logs sandbox KYC & notifications", async () => {
    const storage = new ObjectStorageSandboxAdapter("insurecore-claims-sandbox", "storage-secret");
    storage.putObjectMetadata({
      objectKey: "claims/clm-101/estimate.pdf",
      mimeType: "application/pdf",
      sizeKb: 310,
    });

    const signed = storage.createSignedUrl("claims/clm-101/estimate.pdf", 60);
    expect(storage.verifySignedToken("claims/clm-101/estimate.pdf", signed.token)).toBe(true);

    // Expired token fails verification
    expect(
      storage.verifySignedToken(
        "claims/clm-101/estimate.pdf",
        signed.token,
        signed.expiresAt + 10
      )
    ).toBe(false);

    // Path traversal rejected
    expect(() => storage.sanitizeObjectKey("../../etc/passwd")).toThrow();

    // Identity verification mock
    const identity = new IdentityVerificationMockAdapter();
    expect(identity.verifySyntheticIdentity("maya.lin@example.com").status).toBe("verified");
    expect(identity.verifySyntheticIdentity("pending@example.com").status).toBe("pending");
    expect(identity.verifySyntheticIdentity("fail@example.com").status).toBe("failed");

    // Notification sandbox masks PII
    const notifications = new NotificationSandboxAdapter();
    const ntf = notifications.sendNotification({
      channel: "email",
      recipient: "maya.lin@example.com",
      template: "claim_settled",
      entityId: "clm-101",
    });
    expect(ntf.maskedRecipient).toBe("m***@example.com");
    expect(ntf.mode).toBe("sandbox");
  });

  it("restricts GET /api/v1/integrations/status to administrator", async () => {
    const { app } = createApp();

    const phRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Policy Holder",
      email: "ph-int@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phCookies = phRes.headers["set-cookie"] as unknown as string[];

    const adminRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Admin User",
      email: "admin-int@insurecore.example",
      password: "Password1",
      role: "administrator",
    });
    const adminCookies = adminRes.headers["set-cookie"] as unknown as string[];

    expect(
      (await request(app).get("/api/v1/integrations/status").set("Cookie", phCookies)).status
    ).toBe(403);

    const statusRes = await request(app)
      .get("/api/v1/integrations/status")
      .set("Cookie", adminCookies);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.payment.mode).toBe("sandbox");
    expect(statusRes.body.data.identity.mode).toBe("mock");
  });
});
