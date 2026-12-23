-- BudgetGuard Neon ONLY. Run after payments/setup.sql and ai/setup.sql. No retroactive commissions.
BEGIN;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS referral_code TEXT NOT NULL DEFAULT ('BG-' || UPPER(SUBSTR(MD5(random()::text || clock_timestamp()::text),1,20)));
CREATE UNIQUE INDEX IF NOT EXISTS bg_users_referral_code ON bg_users(referral_code);
DO $setup$
DECLARE t TEXT;
BEGIN
 SELECT format_type(atttypid,atttypmod) INTO t FROM pg_attribute WHERE attrelid='bg_users'::regclass AND attname='id' AND NOT attisdropped;
 EXECUTE format('ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS sponsor_id %s REFERENCES bg_users(id)',t);
 EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_affiliate_commissions (
 id TEXT PRIMARY KEY, payment_id TEXT NOT NULL REFERENCES bg_payments(id), beneficiary_id %s NOT NULL REFERENCES bg_users(id), buyer_id %s NOT NULL REFERENCES bg_users(id), level INTEGER NOT NULL CHECK(level IN (1,2)), plan TEXT NOT NULL, amount NUMERIC(12,2) NOT NULL CHECK(amount>0), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(payment_id,level)
 )$ddl$,t,t);
 EXECUTE format($ddl$CREATE TABLE IF NOT EXISTS bg_affiliate_payouts (
 id TEXT PRIMARY KEY, user_id %s NOT NULL REFERENCES bg_users(id), amount NUMERIC(12,2) NOT NULL CHECK(amount>=500), recipient_name VARCHAR(100) NOT NULL, qr TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','rejected')), reference VARCHAR(100) NOT NULL DEFAULT '', review_note VARCHAR(300) NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ
 )$ddl$,t);
END $setup$;
ALTER TABLE bg_affiliate_commissions DROP CONSTRAINT IF EXISTS bg_affiliate_commissions_plan_check;
ALTER TABLE bg_affiliate_commissions ADD CONSTRAINT bg_affiliate_commissions_plan_check CHECK(plan IN ('pro','premium','smart_ai'));
CREATE INDEX IF NOT EXISTS bg_users_sponsor ON bg_users(sponsor_id);
CREATE INDEX IF NOT EXISTS bg_affiliate_earnings ON bg_affiliate_commissions(beneficiary_id,created_at);
CREATE INDEX IF NOT EXISTS bg_affiliate_payout_user ON bg_affiliate_payouts(user_id,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS bg_affiliate_one_pending ON bg_affiliate_payouts(user_id) WHERE status='pending';
-- Each trigger query gets a fresh Read Committed snapshot AFTER the account lock.
CREATE OR REPLACE FUNCTION bg_validate_affiliate_payout() RETURNS TRIGGER LANGUAGE plpgsql AS $fn$
DECLARE balance NUMERIC;
BEGIN
 PERFORM id FROM bg_users WHERE id=NEW.user_id FOR UPDATE;
 SELECT COALESCE((SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=NEW.user_id),0)
  - COALESCE((SELECT SUM(amount) FROM bg_affiliate_payouts WHERE user_id=NEW.user_id AND status IN ('pending','paid')),0) INTO balance;
 IF NEW.amount>balance THEN RAISE EXCEPTION 'Insufficient available affiliate earnings'; END IF;
 IF EXISTS(SELECT 1 FROM bg_affiliate_payouts WHERE user_id=NEW.user_id AND status='pending') THEN RAISE EXCEPTION 'An affiliate payout is already pending'; END IF;
 RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS bg_payout_balance_guard ON bg_affiliate_payouts;
CREATE TRIGGER bg_payout_balance_guard BEFORE INSERT ON bg_affiliate_payouts FOR EACH ROW EXECUTE FUNCTION bg_validate_affiliate_payout();
-- Approval and commissions commit together; retries cannot create duplicate earnings.
CREATE OR REPLACE FUNCTION bg_credit_affiliates() RETURNS TRIGGER LANGUAGE plpgsql AS $fn$
BEGIN
 IF NEW.status='approved' AND OLD.status='pending' THEN
  INSERT INTO bg_affiliate_commissions(id,payment_id,beneficiary_id,buyer_id,level,plan,amount)
  WITH RECURSIVE uplines AS (
   SELECT sponsor.id,sponsor.sponsor_id,sponsor.pro_until,sponsor.premium_until,sponsor.smart_ai_until,
    1 AS depth,ARRAY[buyer.id,sponsor.id] AS visited
   FROM bg_users buyer JOIN bg_users sponsor ON sponsor.id=buyer.sponsor_id
   WHERE buyer.id=NEW.user_id AND sponsor.id<>buyer.id
   UNION ALL
   SELECT parent.id,parent.sponsor_id,parent.pro_until,parent.premium_until,parent.smart_ai_until,
    u.depth+1,u.visited || parent.id
   FROM uplines u JOIN bg_users parent ON parent.id=u.sponsor_id
   WHERE NOT (parent.id=ANY(u.visited))
  ), qualified AS (
   SELECT id,ROW_NUMBER() OVER (ORDER BY depth) AS level FROM uplines
   WHERE CASE WHEN NEW.plan='smart_ai' THEN smart_ai_until>NOW()
    WHEN NEW.plan='premium' THEN (premium_until>NOW() OR smart_ai_until>NOW())
    WHEN NEW.plan='pro' THEN (pro_until>NOW() OR premium_until>NOW() OR smart_ai_until>NOW()) ELSE FALSE END
   ORDER BY depth LIMIT 2
  )
  SELECT NEW.id || '-' || s.level,NEW.id,s.id,NEW.user_id,s.level,NEW.plan,
   CASE WHEN NEW.plan='smart_ai' THEN CASE WHEN s.level=1 THEN 350 ELSE 100 END
    WHEN NEW.plan='premium' THEN CASE WHEN s.level=1 THEN 250 ELSE 50 END
    ELSE CASE WHEN s.level=1 THEN 10 ELSE 5 END END
  FROM qualified s
  ON CONFLICT(payment_id,level) DO NOTHING;
 END IF;
 RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS bg_payment_affiliates ON bg_payments;
CREATE TRIGGER bg_payment_affiliates AFTER UPDATE OF status ON bg_payments FOR EACH ROW EXECUTE FUNCTION bg_credit_affiliates();
COMMIT;
