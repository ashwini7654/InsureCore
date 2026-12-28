import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

async function setupIncidentContext(app: ReturnType<typeof createApp>["app"]) {
  const agentRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Agent Inc",
    email: "agent-inc@insurecore.example",
    password: "Password1",
    role: "agent",
  });
  const agentCookies = agentRes.headers["set-cookie"] as unknown as string[];

  const phARes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Alice Inc",
    email: "alice-inc@example.com",
    password: "Password1",
    role: "policyholder",
  });
  const phACookies = phARes.headers["set-cookie"] as unknown as string[];
  const phAId = phARes.body.data.user.id as string;

  const phBRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Bob Inc",
    email: "bob-inc@example.com",
    password: "Password1",
    role: "policyholder",
  });
  const phBCookies = phBRes.headers["set-cookie"] as unknown as string[];

  const coRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Claims Officer Inc",
    email: "co-inc@insurecore.example",
    password: "Password1",
    role: "claims_officer",
  });
  const coCookies = coRes.headers["set-cookie"] as unknown as string[];

  const foRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Finance Officer Inc",
    email: "fo-inc@insurecore.example",
    password: "Password1",
    role: "finance_officer",
  });
  const foCookies = foRes.headers["set-cookie"] as unknown as string[];

  const adminRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Admin Inc",
    email: "admin-inc@insurecore.example",
    password: "Password1",
    role: "administrator",
  });
  const adminCookies = adminRes.headers["set-cookie"] as unknown as string[];

  const quoteRes = await request(app)
    .post("/api/v1/quotes")
    .set("Cookie", agentCookies)
    .send({
      productId: "prod-auto-comp",
      applicantName: "Alice Inc",
      applicantEmail: "alice-inc@example.com",
      coverageAmount: 50000,
      deductible: 1000,
      riskRegion: "low",
      effectiveDate: "2026-01-01",
    });

  const policyRes = await request(app)
    .post("/api/v1/policies")
    .set("Cookie", agentCookies)
    .send({ quoteId: quoteRes.body.data.id, holderUserId: phAId });

  return {
    agentCookies,
    phACookies,
    phBCookies,
    coCookies,
    foCookies,
    adminCookies,
    policyId: policyRes.body.data.id as string,
  };
}

describe("Incident Simulation & Defense Verification (INC-01, INC-03, INC-04, INC-05)", () => {
  it("INC-03 & INC-05: blocks incomplete claim review (422) and illegal workflow transitions (409)", async () => {
    const { app } = createApp();
    const { phACookies, coCookies, foCookies, policyId } =
      await setupIncidentContext(app);

    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-04-01",
        incidentType: "Fender collision",
        claimedAmount: 2200,
        description: "Minor fender collision in downtown parking garage.",
      });
    const claimId = claimRes.body.data.id as string;

    // INC-03: Missing evidence blocks advancing to under_review
    const incomplete = await request(app)
      .post(`/api/v1/claims/${claimId}/completeness-check`)
      .set("Cookie", phACookies);
    expect(incomplete.status).toBe(422);
    expect(incomplete.body.error.code).toBe("CLAIM_INCOMPLETE");

    // INC-05: Illegal transition submitted -> settled blocked with 409
    const illegalSettle = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "inc05-bad-settle")
      .send({ claimId });
    expect(illegalSettle.status).toBe(409);
    expect(illegalSettle.body.error.code).toBe("INVALID_CLAIM_TRANSITION");

    // Attach evidence -> advance to under_review -> reject -> attempt rejected -> settled (409)
    await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phACookies)
      .send({ fileName: "photo.jpg", fileType: "image/jpeg", fileSizeKb: 250 });

    const completeRes = await request(app)
      .post(`/api/v1/claims/${claimId}/completeness-check`)
      .set("Cookie", phACookies);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe("under_review");

    const rejectRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .send({ decision: "rejected", rationale: "Excluded wear and tear." });
    expect(rejectRes.status).toBe(200);

    const settleRejected = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "inc05-rej-settle")
      .send({ claimId });
    expect(settleRejected.status).toBe(409);
    expect(settleRejected.body.error.code).toBe("INVALID_CLAIM_TRANSITION");
  });

  it("INC-01 & INC-04: prevents duplicate payout (409), blocks unauthorized document access (403), and logs to audit_logs + /metrics", async () => {
    const { app } = createApp();
    const { agentCookies, phACookies, phBCookies, coCookies, foCookies, adminCookies, policyId } =
      await setupIncidentContext(app);

    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-05-01",
        incidentType: "Windshield crack",
        claimedAmount: 1900,
        description: "Highway rock cracked windshield during commute.",
      });
    const claimId = claimRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phACookies)
      .send({ fileName: "glass-invoice.pdf", fileType: "application/pdf", fileSizeKb: 190 });

    // INC-04: Cross-user policyholder & agent denied from reading evidence
    const crossUserDoc = await request(app)
      .get(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phBCookies)
      .set("X-Request-Id", "inc04-cross-user");
    expect(crossUserDoc.status).toBe(403);

    const agentDoc = await request(app)
      .get(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", agentCookies)
      .set("X-Request-Id", "inc04-agent");
    expect(agentDoc.status).toBe(403);

    // Approve and settle once
    await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .send({ decision: "approved", approvedAmount: 900, rationale: "Approved net of deductible." });

    const firstPayout = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "inc01-key-1")
      .send({ claimId });
    expect(firstPayout.status).toBe(201);

    // INC-01: Replay with same key returns same settlement; new key returns 409
    const replayPayout = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "inc01-key-1")
      .send({ claimId });
    expect(replayPayout.status).toBe(201);
    expect(replayPayout.body.data.id).toBe(firstPayout.body.data.id);

    const dupPayout = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "inc01-key-2")
      .send({ claimId });
    expect(dupPayout.status).toBe(409);
    expect(dupPayout.body.error.code).toBe("DUPLICATE_SETTLEMENT");

    // Verify audit_logs and /metrics captured the security denials
    const logsRes = await request(app)
      .get("/api/v1/audit-logs")
      .set("Cookie", adminCookies);
    const actions = (logsRes.body.data as Array<{ action: string; outcome: string }>).map(
      (l) => `${l.outcome}:${l.action}`
    );
    expect(actions.some((a) => a.includes("denied:") && a.includes("inc04-cross-user"))).toBe(true);
    expect(actions.some((a) => a.includes("denied:") && a.includes("inc04-agent"))).toBe(true);

    const metricsRes = await request(app).get("/metrics");
    expect(metricsRes.text).toContain('insurecore_auth_denials_total{status="403"}');
  });
});
