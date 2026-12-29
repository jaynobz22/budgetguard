-- Run in the BudgetGuard Neon SQL Editor before deploying the new worker.
-- Crypto checkout also requires payments/crypto-setup.sql after this file.
-- Safe to run again: nothing is deleted, no payment is approved and no paid access is granted.
BEGIN;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS pro_until TIMESTAMPTZ;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS unlimited_credits BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bg_users DROP CONSTRAINT IF EXISTS bg_users_credits_check;
ALTER TABLE bg_users ADD CONSTRAINT bg_users_credits_check CHECK (credits >= 0);
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS has_paid_topup BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS last_purchase_saved_at TIMESTAMPTZ;
DO $setup$
DECLARE user_id_type TEXT;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO user_id_type FROM pg_attribute
    WHERE attrelid = 'bg_users'::regclass AND attname = 'id' AND NOT attisdropped;
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_payments (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  reference VARCHAR(80) NOT NULL UNIQUE,
  paid_on DATE NOT NULL,
  amount NUMERIC(10,2) NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note VARCHAR(300) NOT NULL DEFAULT '',
  pro_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)$ddl$, user_id_type);
END $setup$;
-- Which credit pack (or legacy plan) and billing period each payment is for; the amount and credits are fixed by the server.
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'starter';
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS billing_period TEXT;
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS credits_granted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS charged_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS currency VARCHAR(8) NOT NULL DEFAULT 'PHP';
UPDATE bg_payments SET charged_amount = amount WHERE charged_amount = 0;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_amount_check;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_plan_amount;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_billing_period_check;
ALTER TABLE bg_payments ADD CONSTRAINT bg_payments_billing_period_check
  CHECK (billing_period IS NULL OR billing_period IN ('month','year','topup'));
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_status_check;
ALTER TABLE bg_payments ADD CONSTRAINT bg_payments_status_check
  CHECK (status IN ('pending','approved','rejected','completed'));
ALTER TABLE bg_payments ADD CONSTRAINT bg_payments_plan_amount
  CHECK (
    (plan = 'starter' AND amount = 100 AND credits_granted = 250 AND billing_period = 'topup')
    OR (plan = 'sulit' AND amount = 250 AND credits_granted = 750 AND billing_period = 'topup')
    OR (plan = 'negosyo' AND amount = 500 AND credits_granted = 1650 AND billing_period = 'topup')
    OR (plan = 'pakyaw' AND amount = 1000 AND credits_granted = 3500 AND billing_period = 'topup')
    OR (plan = 'pro' AND amount = 150 AND (billing_period IS NULL OR billing_period = 'month'))
    OR (plan = 'premium' AND amount = 1500 AND (billing_period IS NULL OR billing_period = 'year'))
    OR (plan = 'smart_ai' AND amount = 2990 AND billing_period = 'year')
  );
CREATE UNIQUE INDEX IF NOT EXISTS bg_payments_one_pending ON bg_payments(user_id) WHERE status = 'pending';
COMMIT;

