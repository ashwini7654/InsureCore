-- =============================================================================
-- InsureCore Synthetic Seed Data (Idempotent)
-- =============================================================================

-- Synthetic Users (all 6 roles; password for all synthetic seed accounts: "InsureCore2026!")
INSERT INTO users (id, full_name, email, password_hash, role) VALUES
  ('usr-ph-101', 'Maya Lin', 'maya.lin@example.com', '$2a$10$7EqJtq98hPqEX7fNZaFWoO5m3lY0W1vG3E4Y2h1Q8J5G9z7xK5K2m', 'policyholder'),
  ('usr-ag-202', 'Daniel Brooks', 'd.brooks@insurecore.example', '$2a$10$7EqJtq98hPqEX7fNZaFWoO5m3lY0W1vG3E4Y2h1Q8J5G9z7xK5K2m', 'agent'),
  ('usr-uw-303', 'Priya Nair', 'p.nair@insurecore.example', '$2a$10$7EqJtq98hPqEX7fNZaFWoO5m3lY0W1vG3E4Y2h1Q8J5G9z7xK5K2m', 'underwriter'),
  ('usr-co-404', 'Marcus Vance', 'm.vance@insurecore.example', '$2a$10$7EqJtq98hPqEX7fNZaFWoO5m3lY0W1vG3E4Y2h1Q8J5G9z7xK5K2m', 'claims_officer'),
  ('usr-fo-505', 'Elena Rostova', 'e.rostova@insurecore.example', '$2a$10$7EqJtq98hPqEX7fNZaFWoO5m3lY0W1vG3E4Y2h1Q8J5G9z7xK5K2m', 'finance_officer'),
  ('usr-ad-606', 'Samuel Okafor', 's.okafor@insurecore.example', '$2a$10$7EqJtq98hPqEX7fNZaFWoO5m3lY0W1vG3E4Y2h1Q8J5G9z7xK5K2m', 'administrator')
ON CONFLICT (id) DO NOTHING;

-- Products
INSERT INTO products (id, code, name, category, summary, base_rate_percent, min_coverage, max_coverage, default_deductible, highlights) VALUES
  ('prod-auto-comp', 'AUTO-COMP-2026', 'Auto Comprehensive Shield', 'auto', 'Full collision, theft, weather, and third-party liability protection with roadside dispatch.', 2.150, 15000, 250000, 1000, '["Zero-depreciation parts coverage","24/7 digital first-notice-of-loss","Rental replacement up to 30 days"]'::jsonb),
  ('prod-prop-comm', 'PROP-COMM-2026', 'Commercial Property Guard', 'property', 'Building, equipment, inventory, and business interruption protection for modern enterprises.', 1.450, 50000, 5000000, 2500, '["Replacement-cost valuation","Business interruption up to 12 months","Equipment breakdown endorsement"]'::jsonb),
  ('prod-cyber-pro', 'CYBER-PRO-2026', 'Cyber & Data Resilience', 'cyber', 'Incident response, ransomware recovery, regulatory defense, and third-party breach liability.', 1.850, 100000, 10000000, 5000, '["Forensic response SLA under 4 hours","Regulatory fine & notification coverage","Cloud infrastructure interruption"]'::jsonb),
  ('prod-health-exec', 'HLTH-EXEC-2026', 'Essential Health & Life Plus', 'health', 'Inpatient, surgical, preventive care, and term life protection for individuals and teams.', 1.650, 25000, 1500000, 500, '["Cashless network hospital access","Annual preventive diagnostics","Direct beneficiary term benefit"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Coverages
INSERT INTO coverages (id, product_id, name, coverage_limit, deductible, exclusions) VALUES
  ('cov-auto-1', 'prod-auto-comp', 'Collision & Comprehensive', 250000, 1000, 'Commercial racing or intentional damage'),
  ('cov-prop-1', 'prod-prop-comm', 'All-Risk Structure & Inventory', 5000000, 2500, 'Unendorsed flood zones'),
  ('cov-cyber-1', 'prod-cyber-pro', 'Breach Response & Ransomware', 10000000, 5000, 'Prior known unpatched incidents'),
  ('cov-health-1', 'prod-health-exec', 'Inpatient & Surgical Benefit', 1500000, 500, 'Elective cosmetic procedures')
ON CONFLICT (id) DO NOTHING;

-- Insured Parties
INSERT INTO insured_parties (id, user_id, full_name, email, risk_region) VALUES
  ('ip-101', 'usr-ph-101', 'Maya Lin', 'maya.lin@example.com', 'low'),
  ('ip-102', NULL, 'Northwind Logistics LLC', 'risk@northwind.example', 'moderate')
ON CONFLICT (id) DO NOTHING;

-- Quotes & Premiums
INSERT INTO quotes (id, quote_number, product_id, insured_party_id, applicant_name, applicant_email, coverage_amount, deductible, risk_region, effective_date, status, risk_score, created_by_user_id, underwriter_notes) VALUES
  ('qt-9003', 'Q-2026-0903', 'prod-auto-comp', 'ip-101', 'Maya Lin', 'maya.lin@example.com', 45000, 1000, 'low', '2026-04-05', 'bound', 24, 'usr-ag-202', 'Clean 5-year driving history verified.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO premiums (id, quote_id, base_premium, risk_adjustment, deductible_credit, taxes_and_fees, total_annual_premium, monthly_installment) VALUES
  ('prm-9003', 'qt-9003', 968, 0, 180, 47, 835, 70)
ON CONFLICT (id) DO NOTHING;

-- Policies
INSERT INTO policies (id, policy_number, quote_id, product_id, holder_user_id, holder_name, holder_email, coverage_amount, deductible, annual_premium, start_date, end_date, status) VALUES
  ('pol-5001', 'POL-2026-5001', 'qt-9003', 'prod-auto-comp', 'usr-ph-101', 'Maya Lin', 'maya.lin@example.com', 45000, 1000, 835, '2026-04-05', '2027-04-05', 'active')
ON CONFLICT (id) DO NOTHING;

-- Claims, Documents & Decisions
INSERT INTO claims (id, claim_number, policy_id, holder_user_id, holder_name, incident_date, incident_type, claimed_amount, approved_amount, description, status) VALUES
  ('clm-7001', 'CLM-2026-7001', 'pol-5001', 'usr-ph-101', 'Maya Lin', '2026-04-20', 'Windshield & Front Bumper Collision', 3450, NULL, 'Highway debris impact damaged front bumper sensor housing and cracked windshield.', 'under_review')
ON CONFLICT (id) DO NOTHING;

INSERT INTO claim_documents (id, claim_id, file_name, file_type, file_size_kb, uploaded_by_user_id, verified) VALUES
  ('ev-101', 'clm-7001', 'repair-estimate-bay-auto.pdf', 'application/pdf', 428, 'usr-ph-101', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Immutable Audit Seed
INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, outcome) VALUES
  ('aud-seed-1', 'usr-ag-202', 'agent', 'Seeded initial policy POL-2026-5001', 'policy', 'pol-5001', 'success')
ON CONFLICT (id) DO NOTHING;
