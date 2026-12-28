import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

async function bootstrapActorsAndPolicy(app: ReturnType<typeof createApp>["app"]) {
  const agentRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Agent Edge",
    email: "agent-edge@insurecore.example",
    password: "Password1",
    role: "agent",
  });
  const agentCookies = agentRes.headers["set-cookie"] as unknown as string[];

  const phARes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Alice Edge",
    email: "alice-edge@example.com",
    password: "Password1",
    role: "policyholder",
  });
  const phACookies = phARes.headers["set-cookie"] as unknown as string[];
  const phAId = phARes.body.data.user.id as string;

  const phBRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Bob Edge",
    email: "bob-edge@example.com",
    password: "Password1",
    role: "policyholder",
  });
  const phBCookies = phBRes.headers["set-cookie"] as unknown as string[];

  const coRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Claims Officer Edge",
    email: "co-edge@insurecore.example",
    password: "Password1",
    role: "claims_officer",
  });
  const coCookies = coRes.headers["set-cookie"] as unknown as string[];

  const foRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Finance Officer Edge",
    email: "fo-edge@insurecore.example",
    password: "Password1",
    role: "finance_officer",
  });
  const foCookies = foRes.headers["set-cookie"] as unknown as string[];

  const quoteRes = await request(app)
    .post("/api/v1/quotes")
    .set("Cookie", agentCookies)
    .send({
      productId: "prod-auto-comp",
      applicantName: "Alice Edge",
      applicantEmail: "alice-edge@example.com",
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
    policyId: policyRes.body.data.id as string,
    effectiveDate: policyRes.body.data.effectiveDate as string,
    expiryDate: policyRes.body.data.expiryDate as string,
  };
}

describe("Claims & Policy Edge-Case Regression Suite", () => {
  it("enforces policy effectiveDate and expiryDate boundaries on claim submission", async () => {
    const { app } = createApp();
    const { phACookies, policyId, effectiveDate, expiryDate } =
      await bootstrapActorsAndPolicy(app);

    // Day before effectiveDate -> 422 INCIDENT_OUTSIDE_POLICY_PERIOD
    const beforeStart = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2025-12-31",
        incidentType: "Pre-policy damage",
        claimedAmount: 1500,
        description: "Damage occurred before policy effective date.",
      });
    expect(beforeStart.status).toBe(422);
    expect(beforeStart.body.error.code).toBe("INCIDENT_OUTSIDE_POLICY_PERIOD");

    // Day after expiryDate -> 422 INCIDENT_OUTSIDE_POLICY_PERIOD
    const afterExpiry = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2028-01-02",
        incidentType: "Post-expiry damage",
        claimedAmount: 1500,
        description: "Damage occurred after policy expiry date.",
      });
    expect(afterExpiry.status).toBe(422);
    expect(afterExpiry.body.error.code).toBe("INCIDENT_OUTSIDE_POLICY_PERIOD");

    // Exact effectiveDate boundary -> 201
    const onStart = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: effectiveDate,
        incidentType: "Start-date glass crack",
        claimedAmount: 1200,
        description: "Windshield cracked on exact policy start date.",
      });
    expect(onStart.status).toBe(201);

    // Exact expiryDate boundary -> 201
    const onEnd = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: expiryDate,
        incidentType: "Expiry-date fender dent",
        claimedAmount: 1800,
        description: "Fender dented on exact policy expiration date.",
      });
    expect(onEnd.status).toBe(201);
  });

  it("rejects claims exceeding coverage limit and detects duplicate claim fingerprints with 409", async () => {
    const { app } = createApp();
    const { phACookies, policyId } = await bootstrapActorsAndPolicy(app);

    // Exceeds $50,000 coverage limit -> 422 COVERAGE_LIMIT_EXCEEDED
    const overLimit = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-04-01",
        incidentType: "Total loss",
        claimedAmount: 75000,
        description: "Claimed amount exceeds policy coverage limit.",
      });
    expect(overLimit.status).toBe(422);
    expect(overLimit.body.error.code).toBe("COVERAGE_LIMIT_EXCEEDED");

    // First valid claim -> 201
    const firstClaim = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-04-10",
        incidentType: "Rear bumper collision",
        claimedAmount: 2500,
        description: "Rear-ended at intersection causing bumper damage.",
      });
    expect(firstClaim.status).toBe(201);

    // Duplicate claim fingerprint -> 409 DUPLICATE_CLAIM
    const dupClaim = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-04-10",
        incidentType: "Rear bumper collision",
        claimedAmount: 2500,
        description: "Duplicate submission of the same collision incident.",
      });
    expect(dupClaim.status).toBe(409);
    expect(dupClaim.body.error.code).toBe("DUPLICATE_CLAIM");
  });

  it("allows exactly one approval under Promise.all concurrency and enforces payout idempotency", async () => {
    const { app } = createApp();
    const { phACookies, coCookies, foCookies, policyId } =
      await bootstrapActorsAndPolicy(app);

    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-05-01",
        incidentType: "Hail damage",
        claimedAmount: 4200,
        description: "Severe hailstorm dented hood and roof panels.",
      });
    const claimId = claimRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phACookies)
      .send({
        fileName: "hail-estimate.pdf",
        fileType: "application/pdf",
        fileSizeKb: 340,
      });

    // Concurrent approvals: exactly one 200 and one 409
    const [a1, a2] = await Promise.all([
      request(app)
        .post(`/api/v1/claims/${claimId}/assessment`)
        .set("Cookie", coCookies)
        .send({ decision: "approved", approvedAmount: 3200, rationale: "Officer 1 approval" }),
      request(app)
        .post(`/api/v1/claims/${claimId}/assessment`)
        .set("Cookie", coCookies)
        .send({ decision: "approved", approvedAmount: 3200, rationale: "Officer 2 approval" }),
    ]);

    const approvalStatuses = [a1.status, a2.status].sort();
    expect(approvalStatuses).toEqual([200, 409]);

    // Concurrent settlements with SAME Idempotency-Key -> both return 201 with same settlement ID
    const [s1, s2] = await Promise.all([
      request(app)
        .post("/api/v1/settlements")
        .set("Cookie", foCookies)
        .set("Idempotency-Key", "edge-idem-same")
        .send({ claimId }),
      request(app)
        .post("/api/v1/settlements")
        .set("Cookie", foCookies)
        .set("Idempotency-Key", "edge-idem-same")
        .send({ claimId }),
    ]);
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);
    expect(s1.body.data.id).toBe(s2.body.data.id);

    // Second settlement with DIFFERENT Idempotency-Key -> 409 DUPLICATE_SETTLEMENT
    const dupSettle = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "edge-idem-different")
      .send({ claimId });
    expect(dupSettle.status).toBe(409);
    expect(dupSettle.body.error.code).toBe("DUPLICATE_SETTLEMENT");
  });

  it("enforces document authorization and rejects path traversal filenames", async () => {
    const { app } = createApp();
    const { agentCookies, phACookies, phBCookies, policyId } =
      await bootstrapActorsAndPolicy(app);

    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-06-01",
        incidentType: "Side mirror impact",
        claimedAmount: 950,
        description: "Side mirror housing cracked by passing vehicle.",
      });
    const claimId = claimRes.body.data.id as string;

    // Unauthenticated -> 401
    expect((await request(app).get(`/api/v1/claims/${claimId}/evidence`)).status).toBe(401);

    // Non-owning policyholder -> 403
    expect(
      (
        await request(app)
          .get(`/api/v1/claims/${claimId}/evidence`)
          .set("Cookie", phBCookies)
      ).status
    ).toBe(403);

    // Agent -> 403
    expect(
      (
        await request(app)
          .get(`/api/v1/claims/${claimId}/evidence`)
          .set("Cookie", agentCookies)
      ).status
    ).toBe(403);

    // Path traversal filename -> 400
    const badPath = await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phACookies)
      .send({
        fileName: "../secret.pdf",
        fileType: "application/pdf",
        fileSizeKb: 100,
      });
    expect(badPath.status).toBe(400);
  });
});
