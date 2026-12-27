-- Run ONCE in the BudgetGuard Neon SQL Editor, before deploying the new worker.
-- Adds Purchase History only. It does not change accounts, payments or prices.
BEGIN;
DO $setup$
DECLARE user_id_type TEXT;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO user_id_type FROM pg_attribute
    WHERE attrelid = 'bg_users'::regclass AND attname = 'id' AND NOT attisdropped;
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_purchases (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  purchased_on DATE NOT NULL,
  store_name VARCHAR(80) NOT NULL DEFAULT '',
  estimated_total NUMERIC(12,2) NOT NULL CHECK (estimated_total >= 0),
  amount_paid NUMERIC(12,2) NOT NULL CHECK (amount_paid >= 0),
  item_count INTEGER NOT NULL CHECK (item_count > 0),
  items JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)$ddl$, user_id_type);
END $setup$;
ALTER TABLE bg_purchases ADD COLUMN IF NOT EXISTS credits_charged INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_purchases ADD COLUMN IF NOT EXISTS ai_used_in_session BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS bg_purchases_user_date ON bg_purchases(user_id, purchased_on DESC);
COMMIT;
