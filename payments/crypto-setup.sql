-- Run in the BudgetGuard Neon SQL Editor before deploying crypto checkout.
-- Safe to run again; it does not approve payments or grant credits.
BEGIN;

ALTER TABLE bg_payments ALTER COLUMN reference TYPE VARCHAR(120);

DO $crypto$
DECLARE user_id_type TEXT;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO user_id_type FROM pg_attribute
    WHERE attrelid = 'bg_users'::regclass AND attname = 'id' AND NOT attisdropped;
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_crypto_quotes (
    id TEXT PRIMARY KEY,
    user_id %s NOT NULL REFERENCES bg_users(id),
    pack TEXT NOT NULL CHECK (pack IN ('starter','sulit','negosyo','pakyaw')),
    network TEXT NOT NULL CHECK (network IN ('trc20','solana')),
    amount_usdt NUMERIC(18,2) NOT NULL CHECK (amount_usdt > 0),
    php_per_usdt NUMERIC(18,8) NOT NULL CHECK (php_per_usdt > 0),
    rate_updated_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified')),
    tx_hash VARCHAR(90),
    payment_id TEXT UNIQUE REFERENCES bg_payments(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (expires_at > created_at)
  )$ddl$, user_id_type);
END $crypto$;

ALTER TABLE bg_crypto_quotes DROP CONSTRAINT IF EXISTS bg_crypto_quotes_pack_check;
ALTER TABLE bg_crypto_quotes
  ADD CONSTRAINT bg_crypto_quotes_pack_check CHECK (pack IN ('starter','sulit','negosyo','pakyaw'));

CREATE UNIQUE INDEX IF NOT EXISTS bg_crypto_quotes_network_tx
  ON bg_crypto_quotes(network, tx_hash) WHERE tx_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS bg_crypto_quotes_user_created
  ON bg_crypto_quotes(user_id, created_at DESC);

COMMIT;
