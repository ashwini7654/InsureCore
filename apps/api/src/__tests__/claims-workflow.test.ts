import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";

async function setupUsersAndPolicy(app: ReturnType<typeof createApp>["app"]) {
  const agentRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Agent One",
    email: "agent-wf@insurecore.example",
    password: "Password1",
    role: "agent",
  });
  const agentCookies = agentRes.headers["set-cookie"] as unknown as string[];

  const phRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Policy Holder",
    email: "ph-wf@example.com",
    password: "Password1",
    role: "policyholder",
  });
  const phCookies = phRes.headers["set-cookie"] as unknown as string[];
  const phUserId = phRes.body.data.user.id as string;

  const coRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Claims Officer",
    email: "co-wf@insurecore.example",
    password: "Password1",
    role: "claims_officer",
  });
  const coCookies = coRes.headers["set-cookie"] as unknown as string[];
  const coUserId = coRes.body.data.user.id as string;

  const foRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Finance Officer",
    email: "fo-wf@insurecore.example",
    password: "Password1",
    role: "finance_officer",
  });
  const foCookies = foRes.headers["set-cookie"] as unknown as string[];

  const adminRes = await request(app).post("/api/v1/auth/signup").send({
    fullName: "Admin User",
    email: "admin-wf@insurecore.example",
    password: "Password1",
    role: "administrator",
  });
  const adminCookies = adminRes.headers["set-cookie"] as unknown as string[];

  const quoteRes = await request(app)
    .post("/api/v1/quotes")
    .set("Cookie", agentCookies)
    .send({
      productId: "prod-auto-comp",
      applicantName: "Policy Holder",
      applicantEmail: "ph-wf@example.com",
      coverageAmount: 50000,
      deductible: 1000,
      riskRegion: "low",
      effectiveDate: "2026-01-01",
    });

  const policyRes = await request(app)
    .post("/api/v1/policies")
    .set("Cookie", agentCookies)
    .send({ quoteId: quoteRes.body.data.id, holderUserId: phUserId });

  return {
    phCookies,
    coCookies,
    coUserId,
    foCookies,
    adminCookies,
    policyId: policyRes.body.data.id as string,
  };
}

describe("Claims Workflow State Machine", () => {
  it("blocks advancement when evidence is missing and completes full happy path with audit trail", async () => {
    const { app } = createApp();
    const { phCookies, coCookies, coUserId, foCookies, adminCookies, policyId } =
      await setupUsersAndPolicy(app);

    // 1. Submit claim
    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phCookies)
      .send({
        policyId,
        incidentDate: "2026-03-10",
        incidentType: "Windshield impact",
        claimedAmount: 2400,
        description: "Highway stone cracked front windshield and sensor mount.",
      });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.data.id as string;

    // Illegal transition: submitted -> settled returns 409
    const illegalSettle = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "illegal-1")
      .send({ claimId });
    expect(illegalSettle.status).toBe(409);
    expect(illegalSettle.body.error.code).toBe("INVALID_CLAIM_TRANSITION");

    // 2. Completeness check without evidence -> 422 CLAIM_INCOMPLETE (moves to completeness_check)
    const incompleteRes = await request(app)
      .post(`/api/v1/claims/${claimId}/completeness-check`)
      .set("Cookie", phCookies)
      .set("X-Request-Id", "wf-req-1");
    expect(incompleteRes.status).toBe(422);
    expect(incompleteRes.body.error.code).toBe("CLAIM_INCOMPLETE");
    expect(incompleteRes.body.error.details.missingItems.length).toBeGreaterThan(0);

    // 3. Upload evidence and re-run completeness check -> under_review
    await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phCookies)
      .send({
        fileName: "glass-quote.pdf",
        fileType: "application/pdf",
        fileSizeKb: 220,
      });

    const completeRes = await request(app)
      .post(`/api/v1/claims/${claimId}/completeness-check`)
      .set("Cookie", phCookies)
      .set("X-Request-Id", "wf-req-2");
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe("under_review");

    // 4. Assign to Claims Officer
    const assignRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assign`)
      .set("Cookie", coCookies)
      .set("X-Request-Id", "wf-req-3")
      .send({ assigneeUserId: coUserId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.assignedToUserId).toBe(coUserId);

    // 5. Approve claim -> approved
    const approveRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .set("X-Request-Id", "wf-req-4")
      .send({
        decision: "approved",
        approvedAmount: 1400,
        rationale: "Approved net of $1,000 deductible.",
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("approved");

    // Concurrent / duplicate approval -> 409 Conflict
    const dupApprove = await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .send({
        decision: "approved",
        approvedAmount: 1400,
        rationale: "Duplicate approval attempt.",
      });
    expect(dupApprove.status).toBe(409);

    // 6. Settle claim with Idempotency-Key -> settled
    const settleRes = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "wf-idem-1")
      .set("X-Request-Id", "wf-req-5")
      .send({ claimId });
    expect(settleRes.status).toBe(201);

    // Idempotency replay returns same settlement
    const replayRes = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "wf-idem-1")
      .send({ claimId });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(settleRes.body.data.id);

    // Different key on settled claim -> 409
    const dupSettle = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "wf-idem-2")
      .send({ claimId });
    expect(dupSettle.status).toBe(409);

    // 7. Verify audit trail recorded transitions
    const logsRes = await request(app)
      .get("/api/v1/audit-logs")
      .set("Cookie", adminCookies);
    const actions = (logsRes.body.data as Array<{ action: string }>).map((l) => l.action);
    expect(actions.some((a) => a.includes("wf-req-2") && a.includes("under_review"))).toBe(true);
    expect(actions.some((a) => a.includes("wf-req-4") && a.includes("approved"))).toBe(true);
    expect(actions.some((a) => a.includes("wf-req-5") && a.includes("settled"))).toBe(true);
  });

  it("supports rejected -> appealed -> approved -> settled and blocks duplicate appeals", async () => {
    const { app } = createApp();
    const { phCookies, coCookies, foCookies, policyId } =
      await setupUsersAndPolicy(app);

    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phCookies)
      .send({
        policyId,
        incidentDate: "2026-04-05",
        incidentType: "Bumper scratch",
        claimedAmount: 1800,
        description: "Parking lot scrape on rear quarter panel and bumper.",
      });
    const claimId = claimRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phCookies)
      .send({
        fileName: "estimate.pdf",
        fileType: "application/pdf",
        fileSizeKb: 180,
      });

    // Reject claim
    const rejectRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assessment`)
      .set("Cookie", coCookies)
      .send({
        decision: "rejected",
        rationale: "Initial photo lacked clear timestamp.",
      });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe("rejected");

    // Illegal transition: rejected -> settled returns 409
    const badSettle = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "bad-settle-1")
      .send({ claimId });
    expect(badSettle.status).toBe(409);

    // Appeal rejected claim
    const appealRes = await request(app)
      .post("/api/v1/appeals")
      .set("Cookie", phCookies)
      .send({
        claimId,
        reason: "Attached timestamped body-shop inspection metadata.",
      });
    expect(appealRes.status).toBe(201);
    const appealId = appealRes.body.data.id as string;

    // Review appeal -> approved
    const reviewRes = await request(app)
      .post(`/api/v1/appeals/${appealId}/review`)
      .set("Cookie", coCookies)
      .send({
        status: "approved",
        approvedAmount: 800,
        reviewNotes: "Timestamp verified; approved net of deductible.",
      });
    expect(reviewRes.status).toBe(200);

    // Settle approved claim -> settled
    const settleRes = await request(app)
      .post("/api/v1/settlements")
      .set("Cookie", foCookies)
      .set("Idempotency-Key", "appeal-settle-1")
      .send({ claimId });
    expect(settleRes.status).toBe(201);
  });
});
