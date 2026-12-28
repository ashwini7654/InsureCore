import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { redactSensitiveFields } from "../utils/security.js";

describe("InsureCore Access Security, Ownership, Document Permissions & Audit", () => {
  it("enforces cross-user record ownership and blocks Policyholder B from reading Policyholder A's records", async () => {
    const { app } = createApp();

    const agentRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Agent One",
      email: "agent1@insurecore.example",
      password: "Password1",
      role: "agent",
    });
    const agentCookies = agentRes.headers["set-cookie"] as unknown as string[];

    const phARes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Alice Policyholder",
      email: "alice@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phACookies = phARes.headers["set-cookie"] as unknown as string[];
    const phAId = phARes.body.data.user.id as string;

    const phBRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Bob Policyholder",
      email: "bob@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phBCookies = phBRes.headers["set-cookie"] as unknown as string[];

    // Create quote & policy for Alice
    const quoteRes = await request(app)
      .post("/api/v1/quotes")
      .set("Cookie", agentCookies)
      .send({
        productId: "prod-auto-comp",
        applicantName: "Alice Policyholder",
        applicantEmail: "alice@example.com",
        coverageAmount: 50000,
        deductible: 1000,
        riskRegion: "low",
        effectiveDate: "2026-06-01",
      });
    const quoteId = quoteRes.body.data.id as string;

    const policyRes = await request(app)
      .post("/api/v1/policies")
      .set("Cookie", agentCookies)
      .send({ quoteId, holderUserId: phAId });
    const policyId = policyRes.body.data.id as string;

    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Cookie", phACookies)
      .send({
        policyId,
        incidentDate: "2026-06-10",
        incidentType: "Side mirror collision",
        claimedAmount: 1200,
        description: "Side mirror clipped while parked in commercial garage.",
      });
    const claimId = claimRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Cookie", phACookies)
      .send({
        fileName: "mirror-photo.jpg",
        fileType: "image/jpeg",
        fileSizeKb: 420,
      });

    // Bob cannot read Alice's quote, policy, claim, or evidence
    expect(
      (await request(app).get(`/api/v1/quotes/${quoteId}`).set("Cookie", phBCookies)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/policies/${policyId}`).set("Cookie", phBCookies)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/claims/${claimId}`).set("Cookie", phBCookies)).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/claims/${claimId}/evidence`)
          .set("Cookie", phBCookies)
      ).status
    ).toBe(403);

    // Agent cannot read claim evidence documents (restricted to owner, claims, underwriter, finance, admin)
    expect(
      (
        await request(app)
          .get(`/api/v1/claims/${claimId}/evidence`)
          .set("Cookie", agentCookies)
      ).status
    ).toBe(403);
  });

  it("rejects role escalation attempts and unsafe document filenames/MIME types", async () => {
    const { app } = createApp();

    const phRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Alice Policyholder",
      email: "alice2@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phCookies = phRes.headers["set-cookie"] as unknown as string[];

    // Role escalation: policyholder cannot assess claims, settle payouts, or read audit logs
    expect(
      (
        await request(app)
          .post("/api/v1/claims/clm-1/assessment")
          .set("Cookie", phCookies)
          .send({ decision: "approved", rationale: "Self-approval attempt" })
      ).status
    ).toBe(403);

    expect(
      (
        await request(app)
          .post("/api/v1/settlements")
          .set("Cookie", phCookies)
          .set("Idempotency-Key", "k1")
          .send({ claimId: "clm-1" })
      ).status
    ).toBe(403);

    expect(
      (await request(app).get("/api/v1/audit-logs").set("Cookie", phCookies)).status
    ).toBe(403);

    // Unsafe path traversal filename rejected with 400
    const badFilenameRes = await request(app)
      .post("/api/v1/claims/clm-1/evidence")
      .set("Cookie", phCookies)
      .send({
        fileName: "../../etc/passwd",
        fileType: "application/pdf",
        fileSizeKb: 100,
      });
    expect(badFilenameRes.status).toBe(400);
    expect(badFilenameRes.body.error.code).toBe("VALIDATION_ERROR");

    // Disallowed MIME type rejected with 400
    const badMimeRes = await request(app)
      .post("/api/v1/claims/clm-1/evidence")
      .set("Cookie", phCookies)
      .send({
        fileName: "malware.exe",
        fileType: "application/x-msdownload",
        fileSizeKb: 100,
      });
    expect(badMimeRes.status).toBe(400);
    expect(badMimeRes.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("never exposes passwordHash or secrets and records audit logs for sensitive & denied actions", async () => {
    const { app } = createApp();

    const adminRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Admin User",
      email: "admin@insurecore.example",
      password: "Password1",
      role: "administrator",
    });
    const adminCookies = adminRes.headers["set-cookie"] as unknown as string[];
    expect(JSON.stringify(adminRes.body)).not.toContain("passwordHash");

    // Trigger an unauthenticated 401 and a role-denied 403
    await request(app).get("/api/v1/policies").set("X-Request-Id", "req-unauth-1");

    const phRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Regular User",
      email: "user@example.com",
      password: "Password1",
      role: "policyholder",
    });
    const phCookies = phRes.headers["set-cookie"] as unknown as string[];

    await request(app)
      .get("/api/v1/audit-logs")
      .set("Cookie", phCookies)
      .set("X-Request-Id", "req-denied-2");

    // Admin inspects audit logs
    const logsRes = await request(app)
      .get("/api/v1/audit-logs")
      .set("Cookie", adminCookies);
    expect(logsRes.status).toBe(200);
    const logs = logsRes.body.data as Array<{ action: string; outcome: string }>;
    expect(logs.some((l) => l.outcome === "denied" && l.action.includes("req-unauth-1"))).toBe(true);
    expect(logs.some((l) => l.outcome === "denied" && l.action.includes("req-denied-2"))).toBe(true);

    // Redaction helper removes nested sensitive keys
    const sanitized = redactSensitiveFields({
      user: { email: "a@b.com", passwordHash: "secret-hash", token: "jwt-123" },
    });
    expect(sanitized).toEqual({ user: { email: "a@b.com" } });
  });
});
