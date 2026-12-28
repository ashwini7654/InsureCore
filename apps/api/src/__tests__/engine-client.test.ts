import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { PythonEngineClient } from "../modules/integrations/engine.client.js";
import { JobDispatcher } from "../modules/jobs/queue.js";

describe("Python Engine Client & BullMQ Job Dispatcher", () => {
  it("delegates quote premium calculation to PythonEngineClient when configured", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          rule_version: "2026.1.0",
          product_code: "AUTO-COMP-2026",
          base_premium: "1182.50",
          profile_adjusted_premium: "1182.50",
          risk_adjustment: "141.90",
          coverage_limit_loading: "0.00",
          deductible_discount: "180.00",
          taxes_and_fees: "68.66",
          total_annual_premium: "1213.06",
          monthly_installment: "101.09",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const engineClient = new PythonEngineClient("http://engine.local", 2000, mockFetch);
    const { app } = createApp({ engineClient });

    const agentRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Agent Eng",
      email: "agent-eng@insurecore.example",
      password: "Password1",
      role: "agent",
    });
    const cookies = agentRes.headers["set-cookie"] as unknown as string[];

    const quoteRes = await request(app)
      .post("/api/v1/quotes")
      .set("Cookie", cookies)
      .send({
        productId: "prod-auto-comp",
        applicantName: "Maya Lin",
        applicantEmail: "maya@example.com",
        coverageAmount: 55000,
        deductible: 1000,
        riskRegion: "moderate",
        effectiveDate: "2026-06-01",
      });

    expect(quoteRes.status).toBe(201);
    expect(quoteRes.body.data.breakdown.totalAnnualPremium).toBe(1213.06);
    expect(quoteRes.body.data.breakdown.monthlyInstallment).toBe(101.09);
  });

  it("returns 502 RATING_ENGINE_UNAVAILABLE when Python rating engine times out or fails", async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error("Connection timeout");
    };
    const engineClient = new PythonEngineClient("http://engine.local", 100, failingFetch);
    const { app } = createApp({ engineClient });

    const agentRes = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Agent Eng 2",
      email: "agent-eng2@insurecore.example",
      password: "Password1",
      role: "agent",
    });
    const cookies = agentRes.headers["set-cookie"] as unknown as string[];

    const quoteRes = await request(app)
      .post("/api/v1/quotes")
      .set("Cookie", cookies)
      .send({
        productId: "prod-auto-comp",
        applicantName: "Maya Lin",
        applicantEmail: "maya@example.com",
        coverageAmount: 55000,
        deductible: 1000,
        riskRegion: "low",
        effectiveDate: "2026-06-01",
      });

    expect(quoteRes.status).toBe(502);
    expect(quoteRes.body.error.code).toBe("RATING_ENGINE_UNAVAILABLE");
  });

  it("enqueues idempotent notification and document verification jobs via JobDispatcher", async () => {
    const dispatcher = new JobDispatcher();
    const notifId = await dispatcher.enqueueNotification({
      channel: "email",
      recipient: "maya@example.com",
      template: "claim_settled",
      entityId: "clm-101",
      idempotencyKey: "stl-101",
    });
    const docId = await dispatcher.enqueueDocumentScan({
      claimId: "clm-101",
      evidenceId: "ev-101",
      objectKey: "claims/clm-101/estimate.pdf",
      mimeType: "application/pdf",
    });

    expect(notifId).toBe("ntf-stl-101");
    expect(docId).toBe("doc-ev-101");
    expect(dispatcher.getInMemoryJobs()).toHaveLength(2);
    await dispatcher.close();
  });
});
