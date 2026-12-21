-- Run ONCE in the BudgetGuard Neon SQL Editor, before deploying the new worker.
-- No payment is approved and no paid access is granted by this setup.
BEGIN;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS pro_until TIMESTAMPTZ;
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
  amount NUMERIC(10,2) NOT NULL DEFAULT 150 CHECK (amount = 150),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note VARCHAR(300) NOT NULL DEFAULT '',
  pro_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)$ddl$, user_id_type);
END $setup$;
-- Use the actual type of bg_users.id for the foreign key, including UUID installs.
-- The application does not depend on bg_payments.user_id having a particular type.
CREATE UNIQUE INDEX IF NOT EXISTS bg_payments_one_pending ON bg_payments(user_id) WHERE status = 'pending';
COMMIT;
