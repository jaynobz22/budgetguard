-- BudgetGuard Neon ONLY. Run after payments/setup.sql and before the new Worker.
-- Existing users do not receive a trial; only new registrations receive its timestamps.
BEGIN;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS smart_ai_until TIMESTAMPTZ;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS smart_ai_trial_started_at TIMESTAMPTZ;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS smart_ai_trial_expires_at TIMESTAMPTZ;
DO $setup$
DECLARE user_id_type TEXT;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO user_id_type FROM pg_attribute
    WHERE attrelid = 'bg_users'::regclass AND attname = 'id' AND NOT attisdropped;
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_ai_actions (
    id TEXT PRIMARY KEY,
    user_id %s NOT NULL REFERENCES bg_users(id),
    request_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('scan','voice')),
    status TEXT NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','completed','failed')),
    destination TEXT NOT NULL DEFAULT 'cart',
    usage_date DATE NOT NULL,
    model TEXT NOT NULL DEFAULT '',
    estimated_cost NUMERIC(10,4) NOT NULL DEFAULT 0,
    result JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
  )$ddl$, user_id_type);
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_cart_items (
    id TEXT PRIMARY KEY,
    user_id %s NOT NULL REFERENCES bg_users(id),
    name VARCHAR(120) NOT NULL,
    qty NUMERIC(14,3) NOT NULL CHECK(qty > 0),
    unit_price NUMERIC(12,2) NOT NULL CHECK(unit_price >= 0),
    unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )$ddl$, user_id_type);
END $setup$;
CREATE UNIQUE INDEX IF NOT EXISTS bg_ai_request ON bg_ai_actions(user_id,request_id);
ALTER TABLE bg_ai_actions ADD COLUMN IF NOT EXISTS credits_charged INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS bg_ai_trial_usage ON bg_ai_actions(user_id,status,created_at);
CREATE INDEX IF NOT EXISTS bg_ai_daily_usage ON bg_ai_actions(user_id,usage_date,status);
CREATE INDEX IF NOT EXISTS bg_ai_admin_usage ON bg_ai_actions(status,completed_at);
CREATE INDEX IF NOT EXISTS bg_cart_user ON bg_cart_items(user_id,created_at,id);
CREATE TABLE IF NOT EXISTS bg_auth_voice_limits (
  ip_hash TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK(request_count > 0),
  PRIMARY KEY(ip_hash, window_start)
);
COMMIT;
