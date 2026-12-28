import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";

describe("InsureCore Backend API Integration", () => {
  it("exposes /health and /ready with X-Request-Id correlation header", async () => {
    const { app } = createApp();

    const healthRes = await request(app).get("/health").set("X-Request-Id", "req-test-123");
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers["x-request-id"]).toBe("req-test-123");
    expect(healthRes.body.status).toBe("ok");

    const readyRes = await request(app).get("/ready");
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe("ready");
    expect(readyRes.headers["x-request-id"]).toBeTruthy();

    const metricsRes = await request(app).get("/metrics");
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain("insurecore_http_requests_total");
    expect(metricsRes.text).toContain("insurecore_process_uptime_seconds");
  });

  it("handles signup, login with httpOnly SameSite=Lax cookie, /me, and logout", async () => {
    const { app } = createApp();

    const signupRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Maya Lin",
      email: "maya.lin@example.com",
      password: "Password1",
      role: "policyholder",
    });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.success).toBe(true);
    expect(signupRes.body.data.user.email).toBe("maya.lin@example.com");
    expect(signupRes.body.data.user.passwordHash).toBeUndefined();

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: "maya.lin@example.com",
      password: "Password1",
      role: "policyholder",
    });
    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers["set-cookie"] as unknown as string[];
    expect(cookies.some((c) => c.includes("insurecore_access_token=") && c.includes("HttpOnly") && c.includes("SameSite=Lax"))).toBe(true);

    const meRes = await request(app).get("/api/v1/auth/me").set("Cookie", cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.role).toBe("policyholder");

    const logoutRes = await request(app).post("/api/v1/auth/logout").set("Cookie", cookies);
    expect(logoutRes.status).toBe(200);
  });

  it("returns 400 on invalid input and 401/403 on unauthorized or forbidden requests", async () => {
    const { app } = createApp();

    // 401 when unauthenticated
    const unauthRes = await request(app).get("/api/v1/quotes");
    expect(unauthRes.status).toBe(401);

    // Signup policyholder
    const phRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Policy Holder",
      email: "ph@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phCookies = phRes.headers["set-cookie"] as unknown as string[];

    // 400 on invalid quote input
    const badQuoteRes = await request(app)
      .post("/api/v1/quotes")
      .set("Cookie", phCookies)
      .send({ productId: "prod-auto-comp", applicantName: "A", coverageAmount: 100 });
    expect(badQuoteRes.status).toBe(400);
    expect(badQuoteRes.body.error.code).toBe("VALIDATION_ERROR");

    // 403 when policyholder attempts to review a quote (underwriter-only)
    const forbiddenRes = await request(app)
      .post("/api/v1/quotes/qt-missing/review")
      .set("Cookie", phCookies)
      .send({ decision: "approved" });
    expect(forbiddenRes.status).toBe(403);
  });

  it("executes quote -> policy -> claim -> assessment -> idempotent settlement and rejects duplicates with 409", async () => {
    const { app } = createApp();

    const agentRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Daniel Brooks",
      email: "agent@insurecore.example",
      password: "Password1",
      role: "agent",
    });
    const agentCookies = agentRes.headers["set-cookie"] as unknown as string[];

    const phRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Maya Lin",
      email: "maya@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phCookies = phRes.headers["set-cookie"] as unknown as string[];
    const phUserId = phRes.body.data.user.id as string;

    const coRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Marcus Vance",
      email: "claims@insurecore.example",
      password: "Password1",
      role: "claims_officer",
    });
    const coCookies = coRes.headers["set-cookie"] as unknown as string[];

    const foRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Elena Rostova",
      email: "finance@insurecore.example",
      password: "Password1",
      role: "finance_officer",
    });
    const foCookies = foRes.headers["set-cookie"] as unknown as string[];

    // 1. Create Quote
    const quoteRes = await request(app)
      .post("/api/v1/quotes")
      .set("Cookie", agentCookies)
      .send({
        productId: "prod-auto-comp",
        applicantName: "Maya Lin",
        applicantEmail: "maya@example.com",
        coverageAmount: 50000,
        deductible: 1000,
        riskRegion: "low",
        effectiveDate: "2026-05-01",
      });
    expect(quoteRes.status).toBe(201);
    const quoteId = quoteRes.body.data.id as string;

    // 2. Issue Policy from Quote
    const policyRes = await request(app)
      .post("/api/v1/policies")
      .set("Cookie", agentCookies)
      .send({ quoteId, holderUserId: phUserId });
    expect(policyRes.status).toBe(201);
    const policyId = policyRes.body.data.id as string;

    // 3. Submit Claim & Register Evidence as Policyholder
    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phCookies)
      .send({
        policyId,
        incidentDate: "2026-05-15",
        incidentType: "Rear bumper collision",
        claimedAmount: 3200,
        description: "Rear-ended at traffic light resulting in bumper and sensor damage.",
      });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.data.id as string;

    const evRes = await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phCookies)
      .send({
        fileName: "repair-estimate.pdf",
        fileType: "application/pdf",
        fileSizeKb: 310,
      });
    expect(evRes.status).toBe(201);

    // 4. Assess & Approve Claim as Claims Officer
    const assessRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .send({
        decision: "approved",
        approvedAmount: 2200,
        rationale: "Approved net of $1,000 policy deductible.",
      });
    expect(assessRes.status).toBe(200);
    expect(assessRes.body.data.status).toBe("approved");

    // Duplicate claim approval must return 409 Conflict
    const dupAssessRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .send({
        decision: "approved",
        approvedAmount: 2200,
        rationale: "Attempting duplicate approval.",
      });
    expect(dupAssessRes.status).toBe(409);
    expect(dupAssessRes.body.error.code).toBe("DUPLICATE_CLAIM_APPROVAL");

    // 5. Settle Claim as Finance Officer with Idempotency-Key
    const settleRes = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "idem-payout-001")
      .send({ claimId });
    expect(settleRes.status).toBe(201);
    expect(settleRes.body.data.amount).toBe(2200);

    // Replaying same Idempotency-Key returns same settlement without double payout
    const replayRes = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "idem-payout-001")
      .send({ claimId });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(settleRes.body.data.id);

    // Different Idempotency-Key on already-settled claim returns 409 Conflict
    const dupSettleRes = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "idem-payout-002")
      .send({ claimId });
    expect(dupSettleRes.status).toBe(409);
    expect(dupSettleRes.body.error.code).toBe("DUPLICATE_SETTLEMENT");
  });
});
