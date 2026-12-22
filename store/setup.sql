-- Run ONCE in the BudgetGuard Neon SQL Editor, before deploying the new worker.
-- Adds My Store (stock, sales, utang). It does not change accounts, payments, prices or Purchase History.
BEGIN;
DO $setup$
DECLARE t TEXT;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO t FROM pg_attribute
    WHERE attrelid = 'bg_users'::regclass AND attname = 'id' AND NOT attisdropped;
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_store_batches (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)$ddl$, t);
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_store_items (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  name VARCHAR(120) NOT NULL,
  name_key VARCHAR(120) NOT NULL,
  unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
  cost NUMERIC(12,2) NOT NULL CHECK (cost >= 0),
  cash_price NUMERIC(12,2) NOT NULL CHECK (cash_price >= 0),
  credit_price NUMERIC(12,2) NOT NULL CHECK (credit_price >= 0),
  stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_at NUMERIC(14,3) NOT NULL DEFAULT 3 CHECK (low_at >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name_key)
)$ddl$, t);
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_store_customers (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  name VARCHAR(80) NOT NULL,
  name_key VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name_key)
)$ddl$, t);
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_store_sales (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  item_id TEXT NOT NULL,
  item_name VARCHAR(120) NOT NULL,
  unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
  qty NUMERIC(14,3) NOT NULL CHECK (qty > 0),
  unit_cost NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  total NUMERIC(14,2) NOT NULL,
  profit NUMERIC(14,2) NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('cash','credit')),
  customer_id TEXT REFERENCES bg_store_customers(id),
  customer_name VARCHAR(80) NOT NULL DEFAULT '',
  sold_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((kind = 'credit') = (customer_id IS NOT NULL))
)$ddl$, t);
  EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_store_payments (
  id TEXT PRIMARY KEY,
  user_id %s NOT NULL REFERENCES bg_users(id),
  customer_id TEXT NOT NULL REFERENCES bg_store_customers(id),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)$ddl$, t);
END $setup$;
CREATE INDEX IF NOT EXISTS bg_store_sales_user_date ON bg_store_sales(user_id, sold_on DESC);
CREATE INDEX IF NOT EXISTS bg_store_sales_customer ON bg_store_sales(customer_id);
CREATE INDEX IF NOT EXISTS bg_store_payments_customer ON bg_store_payments(customer_id);
COMMIT;
