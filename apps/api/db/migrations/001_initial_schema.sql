-- =============================================================================
-- InsureCore PostgreSQL Initial Schema (001_initial_schema.sql)
-- =============================================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Users & Refresh Tokens
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (
    role IN ('policyholder', 'agent', 'underwriter', 'claims_officer', 'finance_officer', 'administrator')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);

-- 2. Products & Coverages
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(32) NOT NULL CHECK (category IN ('auto', 'property', 'cyber', 'health')),
  summary TEXT NOT NULL,
  base_rate_percent NUMERIC(6, 3) NOT NULL CHECK (base_rate_percent > 0),
  min_coverage NUMERIC(14, 2) NOT NULL CHECK (min_coverage > 0),
  max_coverage NUMERIC(14, 2) NOT NULL CHECK (max_coverage >= min_coverage),
  default_deductible NUMERIC(12, 2) NOT NULL CHECK (default_deductible >= 0),
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coverages (
  id VARCHAR(64) PRIMARY KEY,
  product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  coverage_limit NUMERIC(14, 2) NOT NULL CHECK (coverage_limit > 0),
  deductible NUMERIC(12, 2) NOT NULL CHECK (deductible >= 0),
  exclusions TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_coverages_product_id ON coverages (product_id);

-- 3. Insured Parties
CREATE TABLE IF NOT EXISTS insured_parties (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL,
  risk_region VARCHAR(24) NOT NULL CHECK (risk_region IN ('low', 'moderate', 'elevated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_insured_parties_email ON insured_parties (email);

-- 4. Quotes & Premiums
CREATE TABLE IF NOT EXISTS quotes (
  id VARCHAR(64) PRIMARY KEY,
  quote_number VARCHAR(64) NOT NULL UNIQUE,
  product_id VARCHAR(64) NOT NULL REFERENCES products(id),
  insured_party_id VARCHAR(64) REFERENCES insured_parties(id),
  applicant_name VARCHAR(160) NOT NULL,
  applicant_email VARCHAR(255) NOT NULL,
  coverage_amount NUMERIC(14, 2) NOT NULL CHECK (coverage_amount > 0),
  deductible NUMERIC(12, 2) NOT NULL CHECK (deductible >= 0),
  risk_region VARCHAR(24) NOT NULL CHECK (risk_region IN ('low', 'moderate', 'elevated')),
  effective_date DATE NOT NULL,
  status VARCHAR(32) NOT NULL CHECK (
    status IN ('draft', 'quoted', 'pending_underwriting', 'approved', 'declined', 'bound')
  ),
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  created_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  underwriter_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes (status);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes (created_at DESC);

CREATE TABLE IF NOT EXISTS premiums (
  id VARCHAR(64) PRIMARY KEY,
  quote_id VARCHAR(64) NOT NULL UNIQUE REFERENCES quotes(id) ON DELETE CASCADE,
  base_premium NUMERIC(14, 2) NOT NULL CHECK (base_premium >= 0),
  risk_adjustment NUMERIC(14, 2) NOT NULL CHECK (risk_adjustment >= 0),
  deductible_credit NUMERIC(14, 2) NOT NULL CHECK (deductible_credit >= 0),
  taxes_and_fees NUMERIC(14, 2) NOT NULL CHECK (taxes_and_fees >= 0),
  total_annual_premium NUMERIC(14, 2) NOT NULL CHECK (total_annual_premium > 0),
  monthly_installment NUMERIC(14, 2) NOT NULL CHECK (monthly_installment > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Policies, Endorsements & Renewals
CREATE TABLE IF NOT EXISTS policies (
  id VARCHAR(64) PRIMARY KEY,
  policy_number VARCHAR(64) NOT NULL UNIQUE,
  quote_id VARCHAR(64) UNIQUE REFERENCES quotes(id),
  product_id VARCHAR(64) NOT NULL REFERENCES products(id),
  holder_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  holder_name VARCHAR(160) NOT NULL,
  holder_email VARCHAR(255) NOT NULL,
  coverage_amount NUMERIC(14, 2) NOT NULL CHECK (coverage_amount > 0),
  deductible NUMERIC(12, 2) NOT NULL CHECK (deductible >= 0),
  annual_premium NUMERIC(14, 2) NOT NULL CHECK (annual_premium > 0),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(32) NOT NULL CHECK (
    status IN ('active', 'pending_renewal', 'endorsed', 'expired', 'cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_policy_dates CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_policies_holder_user_id ON policies (holder_user_id);
CREATE INDEX IF NOT EXISTS idx_policies_status ON policies (status);
CREATE INDEX IF NOT EXISTS idx_policies_created_at ON policies (created_at DESC);

CREATE TABLE IF NOT EXISTS endorsements (
  id VARCHAR(64) PRIMARY KEY,
  policy_id VARCHAR(64) NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  coverage_delta NUMERIC(14, 2) NOT NULL CHECK (coverage_delta <> 0),
  effective_date DATE NOT NULL,
  created_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_endorsements_policy_id ON endorsements (policy_id);

CREATE TABLE IF NOT EXISTS policy_renewals (
  id VARCHAR(64) PRIMARY KEY,
  policy_id VARCHAR(64) NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  previous_end_date DATE NOT NULL,
  new_start_date DATE NOT NULL,
  new_end_date DATE NOT NULL,
  renewed_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_renewal_dates CHECK (new_end_date > new_start_date)
);

-- 6. Claims, Documents & Decisions (Assessments + Appeals)
CREATE TABLE IF NOT EXISTS claims (
  id VARCHAR(64) PRIMARY KEY,
  claim_number VARCHAR(64) NOT NULL UNIQUE,
  policy_id VARCHAR(64) NOT NULL REFERENCES policies(id),
  holder_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  holder_name VARCHAR(160) NOT NULL,
  incident_date DATE NOT NULL,
  incident_type VARCHAR(120) NOT NULL,
  claimed_amount NUMERIC(14, 2) NOT NULL CHECK (claimed_amount > 0),
  approved_amount NUMERIC(14, 2) CHECK (approved_amount IS NULL OR approved_amount >= 0),
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL CHECK (
    status IN ('submitted', 'completeness_check', 'under_review', 'approved', 'rejected', 'appealed', 'settled')
  ),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claims_policy_id ON claims (policy_id);
CREATE INDEX IF NOT EXISTS idx_claims_holder_user_id ON claims (holder_user_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims (status);
CREATE INDEX IF NOT EXISTS idx_claims_submitted_at ON claims (submitted_at DESC);

CREATE TABLE IF NOT EXISTS claim_documents (
  id VARCHAR(64) PRIMARY KEY,
  claim_id VARCHAR(64) NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(120) NOT NULL,
  file_size_kb INTEGER NOT NULL CHECK (file_size_kb > 0),
  checksum_sha256 VARCHAR(128),
  uploaded_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claim_documents_claim_id ON claim_documents (claim_id);

CREATE TABLE IF NOT EXISTS claim_decisions (
  id VARCHAR(64) PRIMARY KEY,
  claim_id VARCHAR(64) NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  decision_kind VARCHAR(24) NOT NULL CHECK (decision_kind IN ('assessment', 'appeal')),
  decision VARCHAR(32) NOT NULL CHECK (
    decision IN ('approved', 'rejected', 'completeness_check', 'submitted', 'upheld', 'overturned')
  ),
  approved_amount NUMERIC(14, 2) CHECK (approved_amount IS NULL OR approved_amount >= 0),
  rationale TEXT NOT NULL,
  decided_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Critical domain guard: a claim cannot be approved more than once at the DB level
CREATE UNIQUE INDEX IF NOT EXISTS uq_claim_single_approval
  ON claim_decisions (claim_id)
  WHERE decision = 'approved';

CREATE INDEX IF NOT EXISTS idx_claim_decisions_claim_id ON claim_decisions (claim_id);

-- 7. Payments (Settlements) with idempotency & duplicate-payout protection
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(64) PRIMARY KEY,
  claim_id VARCHAR(64) NOT NULL UNIQUE REFERENCES claims(id),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  status VARCHAR(24) NOT NULL CHECK (status IN ('pending_payout', 'paid')),
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  authorized_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_user_id VARCHAR(64) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action TEXT NOT NULL,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  outcome VARCHAR(16) NOT NULL CHECK (outcome IN ('success', 'denied'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
