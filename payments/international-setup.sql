-- Run in the BudgetGuard Neon SQL Editor before deploying international checkout.
-- Safe to run again; this preserves every payment and grants no credits.
BEGIN;
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS charged_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS currency VARCHAR(8) NOT NULL DEFAULT 'PHP';
UPDATE bg_payments SET charged_amount = amount WHERE charged_amount = 0;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_status_check;
ALTER TABLE bg_payments ADD CONSTRAINT bg_payments_status_check
  CHECK (status IN ('pending','approved','rejected','completed'));
COMMIT;
