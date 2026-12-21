-- Run in the BudgetGuard Neon SQL Editor before deploying the new worker.
-- Safe to run again: nothing is deleted, no payment is approved and no paid access is granted.
BEGIN;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS pro_until TIMESTAMPTZ;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ;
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
  amount NUMERIC(10,2) NOT NULL DEFAULT 150,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note VARCHAR(300) NOT NULL DEFAULT '',
  pro_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)$ddl$, user_id_type);
END $setup$;
-- Use the actual type of bg_users.id for the foreign key, including UUID installs.
-- Which plan each payment is for; the amount must match that plan's price.
ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'pro';
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_amount_check;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_plan_amount;
ALTER TABLE bg_payments ADD CONSTRAINT bg_payments_plan_amount
  CHECK ((plan = 'pro' AND amount = 150) OR (plan = 'premium' AND amount = 1500));
CREATE UNIQUE INDEX IF NOT EXISTS bg_payments_one_pending ON bg_payments(user_id) WHERE status = 'pending';
COMMIT;
