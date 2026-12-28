import crypto from "node:crypto";
import type { DbPoolLike } from "../db/pool.js";
import type { InsuranceRepository } from "./store.js";
import type {
  AppealRecord,
  AuditLogRecord,
  ClaimEvidenceRecord,
  ClaimRecord,
  EndorsementRecord,
  InsuranceProduct,
  PolicyRecord,
  QuoteRecord,
  RefreshTokenRecord,
  SettlementRecord,
  UserRecord,
} from "../types/domain.js";
import { AppError } from "../utils/errors.js";

function mapPgError(err: unknown): never {
  if (err && typeof err === "object" && "code" in err) {
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr.code === "23505") {
      throw new AppError(
        409,
        "CONFLICT",
        "Operation conflicts with an existing unique record."
      );
    }
    if (pgErr.code === "23514") {
      throw new AppError(
        400,
        "CONSTRAINT_VIOLATION",
        "Input violates database integrity constraints."
      );
    }
  }
  throw err;
}

export class PostgresInsuranceRepository implements InsuranceRepository {
  constructor(private readonly pool: DbPoolLike) {}

  async findUserByEmail(email: string): Promise<UserRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT id, full_name, email, password_hash, role, created_at FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email]
    );
    const row = res.rows[0];
    return row ? this.mapUser(row) : undefined;
  }

  async findUserById(id: string): Promise<UserRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT id, full_name, email, password_hash, role, created_at FROM users WHERE id = $1 LIMIT 1",
      [id]
    );
    const row = res.rows[0];
    return row ? this.mapUser(row) : undefined;
  }

  async createUser(user: UserRecord): Promise<UserRecord> {
    try {
      await this.pool.query(
        "INSERT INTO users (id, full_name, email, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
        [user.id, user.fullName, user.email, user.passwordHash, user.role, user.createdAt]
      );
      return user;
    } catch (err) {
      mapPgError(err);
    }
  }

  async saveRefreshToken(token: RefreshTokenRecord): Promise<void> {
    await this.pool.query(
      "INSERT INTO refresh_tokens (token_id, user_id, revoked, expires_at) VALUES ($1, $2, $3, $4)",
      [token.tokenId, token.userId, token.revoked, token.expiresAt]
    );
  }

  async findRefreshToken(tokenId: string): Promise<RefreshTokenRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT token_id, user_id, revoked, expires_at FROM refresh_tokens WHERE token_id = $1 LIMIT 1",
      [tokenId]
    );
    const row = res.rows[0];
    if (!row) return undefined;
    return {
      tokenId: String(row.token_id),
      userId: String(row.user_id),
      revoked: Boolean(row.revoked),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
    };
  }

  async revokeRefreshToken(tokenId: string): Promise<void> {
    await this.pool.query(
      "UPDATE refresh_tokens SET revoked = TRUE WHERE token_id = $1",
      [tokenId]
    );
  }

  async listProducts(): Promise<InsuranceProduct[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT id, code, name, category, summary, base_rate_percent, min_coverage, max_coverage, default_deductible, highlights FROM products ORDER BY name ASC"
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      category: row.category as InsuranceProduct["category"],
      summary: String(row.summary),
      baseRatePercent: Number(row.base_rate_percent),
      minCoverage: Number(row.min_coverage),
      maxCoverage: Number(row.max_coverage),
      defaultDeductible: Number(row.default_deductible),
      highlights: Array.isArray(row.highlights)
        ? (row.highlights as string[])
        : [],
    }));
  }

  async findProductById(id: string): Promise<InsuranceProduct | undefined> {
    const products = await this.listProducts();
    return products.find((p) => p.id === id);
  }

  async listQuotes(): Promise<QuoteRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT q.*, p.name AS product_name,
              pr.base_premium, pr.risk_adjustment, pr.deductible_credit,
              pr.taxes_and_fees, pr.total_annual_premium, pr.monthly_installment,
              u.role AS created_by_role
       FROM quotes q
       JOIN products p ON p.id = q.product_id
       JOIN premiums pr ON pr.quote_id = q.id
       JOIN users u ON u.id = q.created_by_user_id
       ORDER BY q.created_at DESC`
    );
    return res.rows.map((row) => this.mapQuote(row));
  }

  async findQuoteById(id: string): Promise<QuoteRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT q.*, p.name AS product_name,
              pr.base_premium, pr.risk_adjustment, pr.deductible_credit,
              pr.taxes_and_fees, pr.total_annual_premium, pr.monthly_installment,
              u.role AS created_by_role
       FROM quotes q
       JOIN products p ON p.id = q.product_id
       JOIN premiums pr ON pr.quote_id = q.id
       JOIN users u ON u.id = q.created_by_user_id
       WHERE q.id = $1 LIMIT 1`,
      [id]
    );
    const row = res.rows[0];
    return row ? this.mapQuote(row) : undefined;
  }

  async saveQuote(quote: QuoteRecord): Promise<QuoteRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO quotes (
          id, quote_number, product_id, applicant_name, applicant_email,
          coverage_amount, deductible, risk_region, effective_date,
          status, risk_score, created_by_user_id, underwriter_notes, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          underwriter_notes = EXCLUDED.underwriter_notes`,
        [
          quote.id,
          quote.quoteNumber,
          quote.productId,
          quote.applicantName,
          quote.applicantEmail,
          quote.coverageAmount,
          quote.deductible,
          quote.riskRegion,
          quote.effectiveDate,
          quote.status,
          quote.riskScore,
          quote.createdByUserId,
          quote.underwriterNotes ?? null,
          quote.createdAt,
        ]
      );

      await client.query(
        `INSERT INTO premiums (
          id, quote_id, base_premium, risk_adjustment, deductible_credit,
          taxes_and_fees, total_annual_premium, monthly_installment
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (quote_id) DO NOTHING`,
        [
          `prm-${quote.id}`,
          quote.id,
          quote.breakdown.basePremium,
          quote.breakdown.riskAdjustment,
          quote.breakdown.deductibleCredit,
          quote.breakdown.taxesAndFees,
          quote.breakdown.totalAnnualPremium,
          quote.breakdown.monthlyInstallment,
        ]
      );

      await client.query("COMMIT");
      return quote;
    } catch (err) {
      await client.query("ROLLBACK");
      mapPgError(err);
    } finally {
      client.release();
    }
  }

  async listPolicies(): Promise<PolicyRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT po.*, p.name AS product_name, p.category
       FROM policies po
       JOIN products p ON p.id = po.product_id
       ORDER BY po.created_at DESC`
    );
    const policies: PolicyRecord[] = [];
    for (const row of res.rows) {
      const endorsements = await this.listEndorsementsForPolicy(String(row.id));
      policies.push(this.mapPolicy(row, endorsements));
    }
    return policies;
  }

  async findPolicyById(id: string): Promise<PolicyRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT po.*, p.name AS product_name, p.category
       FROM policies po
       JOIN products p ON p.id = po.product_id
       WHERE po.id = $1 LIMIT 1`,
      [id]
    );
    const row = res.rows[0];
    if (!row) return undefined;
    const endorsements = await this.listEndorsementsForPolicy(id);
    return this.mapPolicy(row, endorsements);
  }

  async savePolicy(policy: PolicyRecord): Promise<PolicyRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO policies (
          id, policy_number, quote_id, product_id, holder_user_id, holder_name,
          holder_email, coverage_amount, deductible, annual_premium,
          start_date, end_date, status, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        ON CONFLICT (id) DO UPDATE SET
          coverage_amount = EXCLUDED.coverage_amount,
          start_date = EXCLUDED.start_date,
          end_date = EXCLUDED.end_date,
          status = EXCLUDED.status`,
        [
          policy.id,
          policy.policyNumber,
          policy.quoteId ?? null,
          policy.productId,
          policy.holderUserId,
          policy.holderName,
          policy.holderEmail,
          policy.coverageAmount,
          policy.deductible,
          policy.annualPremium,
          policy.effectiveDate,
          policy.expiryDate,
          policy.status,
          policy.createdAt,
        ]
      );

      for (const end of policy.endorsements) {
        await client.query(
          `INSERT INTO endorsements (id, policy_id, reason, coverage_delta, effective_date, created_by_user_id, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
          [
            end.id,
            policy.id,
            end.reason,
            end.coverageDelta,
            end.effectiveDate,
            end.createdByUserId,
            end.createdAt,
          ]
        );
      }

      await client.query("COMMIT");
      return policy;
    } catch (err) {
      await client.query("ROLLBACK");
      mapPgError(err);
    } finally {
      client.release();
    }
  }

  async listClaims(): Promise<ClaimRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT c.*, po.policy_number
       FROM claims c
       JOIN policies po ON po.id = c.policy_id
       ORDER BY c.submitted_at DESC`
    );
    const claims: ClaimRecord[] = [];
    for (const row of res.rows) {
      const evidence = await this.listEvidenceForClaim(String(row.id));
      claims.push(this.mapClaim(row, evidence));
    }
    return claims;
  }

  async findClaimById(id: string): Promise<ClaimRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT c.*, po.policy_number
       FROM claims c
       JOIN policies po ON po.id = c.policy_id
       WHERE c.id = $1 LIMIT 1`,
      [id]
    );
    const row = res.rows[0];
    if (!row) return undefined;
    const evidence = await this.listEvidenceForClaim(id);
    return this.mapClaim(row, evidence);
  }

  async saveClaim(claim: ClaimRecord): Promise<ClaimRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT id FROM claims WHERE id = $1 FOR UPDATE", [claim.id]);
      await client.query(
        `INSERT INTO claims (
          id, claim_number, policy_id, holder_user_id, holder_name,
          incident_date, incident_type, claimed_amount, approved_amount,
          description, status, submitted_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          approved_amount = EXCLUDED.approved_amount`,
        [
          claim.id,
          claim.claimNumber,
          claim.policyId,
          claim.holderUserId,
          claim.holderName,
          claim.incidentDate,
          claim.incidentType,
          claim.claimedAmount,
          claim.approvedAmount ?? null,
          claim.description,
          claim.status,
          claim.submittedAt,
        ]
      );

      for (const ev of claim.evidence) {
        await client.query(
          `INSERT INTO claim_documents (
            id, claim_id, file_name, file_type, file_size_kb,
            checksum_sha256, uploaded_by_user_id, verified, uploaded_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
          [
            ev.id,
            claim.id,
            ev.fileName,
            ev.fileType,
            ev.fileSizeKb,
            ev.checksumSha256 ?? null,
            ev.uploadedByUserId,
            ev.verified,
            ev.uploadedAt,
          ]
        );
      }

      if (claim.assessment) {
        await client.query(
          `INSERT INTO claim_decisions (
            id, claim_id, decision_kind, decision, approved_amount,
            rationale, decided_by_user_id, decided_at
          ) VALUES ($1,$2,'assessment',$3,$4,$5,$6,$7)
          ON CONFLICT (id) DO NOTHING`,
          [
            claim.assessment.id,
            claim.id,
            claim.assessment.decision,
            claim.assessment.approvedAmount ?? null,
            claim.assessment.rationale,
            claim.assessment.assessedByUserId,
            claim.assessment.assessedAt,
          ]
        );
      }

      await client.query("COMMIT");
      return claim;
    } catch (err) {
      await client.query("ROLLBACK");
      mapPgError(err);
    } finally {
      client.release();
    }
  }

  async listAppeals(): Promise<AppealRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM claim_decisions WHERE decision_kind = 'appeal' ORDER BY decided_at DESC"
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      claimId: String(row.claim_id),
      reason: String(row.rationale),
      status: row.decision as AppealRecord["status"],
      submittedByUserId: String(row.decided_by_user_id),
      createdAt: new Date(String(row.decided_at)).toISOString(),
      updatedAt: new Date(String(row.decided_at)).toISOString(),
    }));
  }

  async findAppealById(id: string): Promise<AppealRecord | undefined> {
    const appeals = await this.listAppeals();
    return appeals.find((a) => a.id === id);
  }

  async saveAppeal(appeal: AppealRecord): Promise<AppealRecord> {
    await this.pool.query(
      `INSERT INTO claim_decisions (
        id, claim_id, decision_kind, decision, rationale, decided_by_user_id, decided_at
      ) VALUES ($1,$2,'appeal',$3,$4,$5,$6)
      ON CONFLICT (id) DO UPDATE SET
        decision = EXCLUDED.decision,
        rationale = EXCLUDED.rationale`,
      [
        appeal.id,
        appeal.claimId,
        appeal.status,
        appeal.reviewNotes ?? appeal.reason,
        appeal.reviewedByUserId ?? appeal.submittedByUserId,
        appeal.updatedAt,
      ]
    );
    return appeal;
  }

  async listSettlements(): Promise<SettlementRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM payments ORDER BY paid_at DESC"
    );
    return res.rows.map((row) => this.mapSettlement(row));
  }

  async findSettlementByClaimId(claimId: string): Promise<SettlementRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM payments WHERE claim_id = $1 LIMIT 1",
      [claimId]
    );
    const row = res.rows[0];
    return row ? this.mapSettlement(row) : undefined;
  }

  async findSettlementByIdempotencyKey(key: string): Promise<SettlementRecord | undefined> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1",
      [key]
    );
    const row = res.rows[0];
    return row ? this.mapSettlement(row) : undefined;
  }

  async saveSettlement(settlement: SettlementRecord): Promise<SettlementRecord> {
    try {
      await this.pool.query(
        `INSERT INTO payments (id, claim_id, amount, status, idempotency_key, authorized_by_user_id, paid_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          settlement.id,
          settlement.claimId,
          settlement.amount,
          settlement.status,
          settlement.idempotencyKey,
          settlement.authorizedByUserId,
          settlement.paidAt,
        ]
      );
      return settlement;
    } catch (err) {
      mapPgError(err);
    }
  }

  async appendAuditLog(entry: AuditLogRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO audit_logs (id, timestamp, actor_user_id, actor_role, action, entity_type, entity_id, outcome)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        entry.id || `aud-${crypto.randomUUID()}`,
        entry.timestamp,
        entry.actorUserId,
        entry.actorRole,
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.outcome,
      ]
    );
  }

  async listAuditLogs(): Promise<AuditLogRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100"
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      timestamp: new Date(String(row.timestamp)).toISOString(),
      actorUserId: String(row.actor_user_id),
      actorRole: row.actor_role as AuditLogRecord["actorRole"],
      action: String(row.action),
      entityType: String(row.entity_type),
      entityId: String(row.entity_id),
      outcome: row.outcome as AuditLogRecord["outcome"],
    }));
  }

  private async listEndorsementsForPolicy(policyId: string): Promise<EndorsementRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM endorsements WHERE policy_id = $1 ORDER BY created_at ASC",
      [policyId]
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      policyId: String(row.policy_id),
      reason: String(row.reason),
      coverageDelta: Number(row.coverage_delta),
      effectiveDate: String(row.effective_date),
      createdByUserId: String(row.created_by_user_id),
      createdAt: new Date(String(row.created_at)).toISOString(),
    }));
  }

  private async listEvidenceForClaim(claimId: string): Promise<ClaimEvidenceRecord[]> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM claim_documents WHERE claim_id = $1 ORDER BY uploaded_at ASC",
      [claimId]
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      claimId: String(row.claim_id),
      fileName: String(row.file_name),
      fileType: String(row.file_type),
      fileSizeKb: Number(row.file_size_kb),
      checksumSha256: row.checksum_sha256 ? String(row.checksum_sha256) : undefined,
      uploadedByUserId: String(row.uploaded_by_user_id),
      uploadedAt: new Date(String(row.uploaded_at)).toISOString(),
      verified: Boolean(row.verified),
    }));
  }

  private mapUser(row: Record<string, unknown>): UserRecord {
    return {
      id: String(row.id),
      fullName: String(row.full_name),
      email: String(row.email),
      passwordHash: String(row.password_hash),
      role: row.role as UserRecord["role"],
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  }

  private mapQuote(row: Record<string, unknown>): QuoteRecord {
    return {
      id: String(row.id),
      quoteNumber: String(row.quote_number),
      productId: String(row.product_id),
      productName: String(row.product_name),
      applicantName: String(row.applicant_name),
      applicantEmail: String(row.applicant_email),
      coverageAmount: Number(row.coverage_amount),
      deductible: Number(row.deductible),
      riskRegion: row.risk_region as QuoteRecord["riskRegion"],
      effectiveDate: String(row.effective_date),
      status: row.status as QuoteRecord["status"],
      riskScore: Number(row.risk_score),
      breakdown: {
        basePremium: Number(row.base_premium),
        riskAdjustment: Number(row.risk_adjustment),
        deductibleCredit: Number(row.deductible_credit),
        taxesAndFees: Number(row.taxes_and_fees),
        totalAnnualPremium: Number(row.total_annual_premium),
        monthlyInstallment: Number(row.monthly_installment),
      },
      createdByUserId: String(row.created_by_user_id),
      createdByRole: row.created_by_role as QuoteRecord["createdByRole"],
      createdAt: new Date(String(row.created_at)).toISOString(),
      underwriterNotes: row.underwriter_notes ? String(row.underwriter_notes) : undefined,
    };
  }

  private mapPolicy(
    row: Record<string, unknown>,
    endorsements: EndorsementRecord[]
  ): PolicyRecord {
    return {
      id: String(row.id),
      policyNumber: String(row.policy_number),
      quoteId: row.quote_id ? String(row.quote_id) : undefined,
      productId: String(row.product_id),
      productName: String(row.product_name),
      category: row.category as PolicyRecord["category"],
      holderUserId: String(row.holder_user_id),
      holderName: String(row.holder_name),
      holderEmail: String(row.holder_email),
      coverageAmount: Number(row.coverage_amount),
      deductible: Number(row.deductible),
      annualPremium: Number(row.annual_premium),
      effectiveDate: String(row.start_date),
      expiryDate: String(row.end_date),
      status: row.status as PolicyRecord["status"],
      endorsements,
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  }

  private mapClaim(
    row: Record<string, unknown>,
    evidence: ClaimEvidenceRecord[]
  ): ClaimRecord {
    return {
      id: String(row.id),
      claimNumber: String(row.claim_number),
      policyId: String(row.policy_id),
      policyNumber: String(row.policy_number),
      holderUserId: String(row.holder_user_id),
      holderName: String(row.holder_name),
      incidentDate: String(row.incident_date),
      incidentType: String(row.incident_type),
      claimedAmount: Number(row.claimed_amount),
      approvedAmount:
        row.approved_amount !== null && row.approved_amount !== undefined
          ? Number(row.approved_amount)
          : undefined,
      description: String(row.description),
      status: row.status as ClaimRecord["status"],
      evidence,
      submittedAt: new Date(String(row.submitted_at)).toISOString(),
    };
  }

  private mapSettlement(row: Record<string, unknown>): SettlementRecord {
    return {
      id: String(row.id),
      claimId: String(row.claim_id),
      amount: Number(row.amount),
      status: row.status as SettlementRecord["status"],
      idempotencyKey: String(row.idempotency_key),
      authorizedByUserId: String(row.authorized_by_user_id),
      paidAt: new Date(String(row.paid_at)).toISOString(),
    };
  }
}
