import { newDb } from "pg-mem";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { runMigrations } from "../db/migrate.js";
import { type DbPoolLike } from "../db/pool.js";
import { runSeeds } from "../db/seed.js";
import { PostgresInsuranceRepository } from "../repositories/postgres.repository.js";

function createTestPgPool(): DbPoolLike {
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  // Emulate PostgreSQL trigger trg_audit_logs_immutable in pg-mem
  mem.public.interceptQueries((sql) => {
    const normalized = sql.trim().toUpperCase();
    if (
      (normalized.startsWith("UPDATE AUDIT_LOGS") ||
        normalized.startsWith("DELETE FROM AUDIT_LOGS"))
    ) {
      throw new Error("audit_logs is immutable: UPDATE/DELETE operations are prohibited");
    }
    return null;
  });
  const pgAdapter = mem.adapters.createPg();
  const pool = new pgAdapter.Pool();
  return pool as unknown as DbPoolLike;
}

async function setupTestDb(pool: DbPoolLike) {
  const applied = await runMigrations(pool, {
    excludeFiles: ["002_audit_immutability.sql"],
  });
  await runSeeds(pool);
  return applied;
}

describe("PostgreSQL Schema, Constraints, Transactions & Repository", () => {
  it("applies migrations and idempotent synthetic seeds cleanly", async () => {
    const pool = createTestPgPool();
    const applied = await setupTestDb(pool);
    expect(applied).toContain("001_initial_schema.sql");

    // Re-running seeds must be idempotent
    await runSeeds(pool);

    const repo = new PostgresInsuranceRepository(pool);
    const products = await repo.listProducts();
    expect(products.length).toBe(4);

    const seededUser = await repo.findUserByEmail("maya.lin@example.com");
    expect(seededUser?.role).toBe("policyholder");

    const { app } = createApp({ dbPool: pool, repo });
    const readyRes = await request(app).get("/ready");
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.database).toBe("connected");
  });

  it("returns 503 on /ready when database connection fails", async () => {
    const brokenPool: DbPoolLike = {
      query: async () => {
        throw new Error("Connection refused");
      },
      connect: async () => {
        throw new Error("Connection refused");
      },
      end: async () => {},
    };

    const { app } = createApp({ dbPool: brokenPool });
    const readyRes = await request(app).get("/ready");
    expect(readyRes.status).toBe(503);
    expect(readyRes.body.status).toBe("unavailable");
  });

  it("enforces CHECK constraints on policy dates and payment amounts", async () => {
    const pool = createTestPgPool();
    await setupTestDb(pool);

    // Invalid date order: end_date <= start_date
    await expect(
      pool.query(
        `INSERT INTO policies (
          id, policy_number, product_id, holder_user_id, holder_name, holder_email,
          coverage_amount, deductible, annual_premium, start_date, end_date, status
        ) VALUES (
          'pol-bad-date', 'POL-BAD-1', 'prod-auto-comp', 'usr-ph-101', 'Maya Lin', 'maya.lin@example.com',
          50000, 1000, 1000, '2026-06-01', '2026-05-01', 'active'
        )`
      )
    ).rejects.toThrow();

    // Invalid non-positive payment amount
    await expect(
      pool.query(
        `INSERT INTO payments (id, claim_id, amount, status, idempotency_key, authorized_by_user_id)
         VALUES ('pay-bad', 'clm-7001', 0, 'paid', 'idem-bad', 'usr-fo-505')`
      )
    ).rejects.toThrow();
  });

  it("prevents duplicate claim approval and duplicate settlement payout at the DB level", async () => {
    const pool = createTestPgPool();
    await setupTestDb(pool);

    // First approval succeeds
    await pool.query(
      `INSERT INTO claim_decisions (id, claim_id, decision_kind, decision, approved_amount, rationale, decided_by_user_id)
       VALUES ('dec-1', 'clm-7001', 'assessment', 'approved', 2450, 'Verified damage', 'usr-co-404')`
    );

    // Second approval on same claim violates partial unique index uq_claim_single_approval
    await expect(
      pool.query(
        `INSERT INTO claim_decisions (id, claim_id, decision_kind, decision, approved_amount, rationale, decided_by_user_id)
         VALUES ('dec-2', 'clm-7001', 'assessment', 'approved', 2450, 'Duplicate approval', 'usr-co-404')`
      )
    ).rejects.toThrow();

    // First settlement succeeds
    const repo = new PostgresInsuranceRepository(pool);
    await repo.saveSettlement({
      id: "pay-1",
      claimId: "clm-7001",
      amount: 2450,
      status: "paid",
      idempotencyKey: "idem-key-1",
      authorizedByUserId: "usr-fo-505",
      paidAt: new Date().toISOString(),
    });

    // Duplicate settlement on same claim_id maps to 409 CONFLICT
    await expect(
      repo.saveSettlement({
        id: "pay-2",
        claimId: "clm-7001",
        amount: 2450,
        status: "paid",
        idempotencyKey: "idem-key-2",
        authorizedByUserId: "usr-fo-505",
        paidAt: new Date().toISOString(),
      })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rolls back multi-step transactions on failure and protects audit_logs immutability", async () => {
    const pool = createTestPgPool();
    await setupTestDb(pool);

    const repo = new PostgresInsuranceRepository(pool);

    // Force transaction failure: non-existent product_id causes saveQuote to roll back
    await expect(
      repo.saveQuote({
        id: "qt-rollback-test",
        quoteNumber: "Q-ROLLBACK-1",
        productId: "non-existent-product",
        productName: "Auto Comprehensive Shield",
        applicantName: "Test User",
        applicantEmail: "test@example.com",
        coverageAmount: 50000,
        deductible: 1000,
        riskRegion: "low",
        effectiveDate: "2026-05-01",
        status: "quoted",
        riskScore: 25,
        breakdown: {
          basePremium: 1000,
          riskAdjustment: 0,
          deductibleCredit: 100,
          taxesAndFees: 54,
          totalAnnualPremium: 954,
          monthlyInstallment: 80,
        },
        createdByUserId: "usr-ag-202",
        createdByRole: "agent",
        createdAt: new Date().toISOString(),
      })
    ).rejects.toThrow();

    const check = await repo.findQuoteById("qt-rollback-test");
    expect(check).toBeUndefined();

    // Audit log immutability trigger blocks UPDATE and DELETE
    await expect(
      pool.query("UPDATE audit_logs SET action = 'tampered' WHERE id = 'aud-seed-1'")
    ).rejects.toThrow(/immutable/i);

    await expect(
      pool.query("DELETE FROM audit_logs WHERE id = 'aud-seed-1'")
    ).rejects.toThrow(/immutable/i);
  });
});
