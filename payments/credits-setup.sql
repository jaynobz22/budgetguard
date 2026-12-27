-- BudgetGuard Neon Migration: Subscriptions -> Pay-As-You-Go Credits
-- Safe & idempotent: run once in the Neon SQL Editor before deploying the updated Worker.
BEGIN;

ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_users DROP CONSTRAINT IF EXISTS bg_users_credits_check;
ALTER TABLE bg_users ADD CONSTRAINT bg_users_credits_check CHECK (credits >= 0);

ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS has_paid_topup BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS last_purchase_saved_at TIMESTAMPTZ;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS credits_migrated BOOLEAN NOT NULL DEFAULT FALSE;

-- Migrate existing users once without overwriting already-migrated balances:
-- 1) Users with an approved payment are marked as paid members.
UPDATE bg_users u
SET has_paid_topup = TRUE
WHERE EXISTS (SELECT 1 FROM bg_payments p WHERE p.user_id = u.id AND p.status = 'approved');

-- 2) Active legacy subscribers receive a fair starter credit grant if not yet migrated.
--    Free accounts keep up to 25 remaining free-taste credits (no expiration).
UPDATE bg_users u
SET credits = CASE
    WHEN u.smart_ai_until > NOW() THEN GREATEST(u.credits, 1650)
    WHEN u.premium_until > NOW() THEN GREATEST(u.credits, 750)
    WHEN u.pro_until > NOW() THEN GREATEST(u.credits, 250)
    ELSE GREATEST(u.credits, GREATEST(0, 25 - COALESCE((
      SELECT COUNT(*)::int FROM bg_ai_actions a WHERE a.user_id = u.id AND a.status IN ('reserved','completed')
    ), 0)))
  END,
  credits_migrated = TRUE
WHERE u.credits_migrated = FALSE;

ALTER TABLE bg_payments ADD COLUMN IF NOT EXISTS credits_granted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_amount_check;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_plan_amount;
ALTER TABLE bg_payments DROP CONSTRAINT IF EXISTS bg_payments_billing_period_check;
ALTER TABLE bg_payments ADD CONSTRAINT bg_payments_billing_period_check
  CHECK (billing_period IS NULL OR billing_period IN ('month','year','topup'));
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

ALTER TABLE bg_ai_actions ADD COLUMN IF NOT EXISTS credits_charged INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_purchases ADD COLUMN IF NOT EXISTS credits_charged INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bg_purchases ADD COLUMN IF NOT EXISTS ai_used_in_session BOOLEAN NOT NULL DEFAULT FALSE;

-- Update affiliate commissions for Pay-As-You-Go Credit Packs (15% Level 1, 5% Level 2)
ALTER TABLE bg_affiliate_commissions DROP CONSTRAINT IF EXISTS bg_affiliate_commissions_plan_check;
ALTER TABLE bg_affiliate_commissions ADD CONSTRAINT bg_affiliate_commissions_plan_check
  CHECK (plan IN ('pro','premium','smart_ai','starter','sulit','negosyo','pakyaw'));

CREATE OR REPLACE FUNCTION bg_credit_affiliates() RETURNS TRIGGER LANGUAGE plpgsql AS $fn$
BEGIN
 IF NEW.status='approved' AND OLD.status='pending' THEN
  INSERT INTO bg_affiliate_commissions(id,payment_id,beneficiary_id,buyer_id,level,plan,amount)
  WITH RECURSIVE uplines AS (
   SELECT sponsor.id,sponsor.sponsor_id,sponsor.pro_until,sponsor.premium_until,sponsor.smart_ai_until,sponsor.has_paid_topup,
    1 AS depth,ARRAY[buyer.id,sponsor.id] AS visited
   FROM bg_users buyer JOIN bg_users sponsor ON sponsor.id=buyer.sponsor_id
   WHERE buyer.id=NEW.user_id AND sponsor.id<>buyer.id
   UNION ALL
   SELECT parent.id,parent.sponsor_id,parent.pro_until,parent.premium_until,parent.smart_ai_until,parent.has_paid_topup,
    u.depth+1,u.visited || parent.id
   FROM uplines u JOIN bg_users parent ON parent.id=u.sponsor_id
   WHERE NOT (parent.id=ANY(u.visited))
  ), qualified AS (
   SELECT id,ROW_NUMBER() OVER (ORDER BY depth) AS level FROM uplines
   WHERE CASE
    WHEN NEW.plan IN ('starter','sulit','negosyo','pakyaw') THEN (
      has_paid_topup=TRUE OR pro_until>NOW() OR premium_until>NOW() OR smart_ai_until>NOW()
      OR EXISTS(SELECT 1 FROM bg_payments bp WHERE bp.user_id=uplines.id AND bp.status='approved')
    )
    WHEN NEW.plan='smart_ai' THEN smart_ai_until>NOW()
    WHEN NEW.plan='premium' THEN (premium_until>NOW() OR smart_ai_until>NOW())
    WHEN NEW.plan='pro' THEN (pro_until>NOW() OR premium_until>NOW() OR smart_ai_until>NOW())
    ELSE FALSE END
   ORDER BY depth LIMIT 2
  )
  SELECT NEW.id || '-' || s.level,NEW.id,s.id,NEW.user_id,s.level,NEW.plan,
   CASE
    WHEN NEW.plan IN ('starter','sulit','negosyo','pakyaw') THEN ROUND(NEW.amount * (CASE WHEN s.level=1 THEN 0.15 ELSE 0.05 END), 2)
    WHEN NEW.plan='smart_ai' THEN CASE WHEN s.level=1 THEN 350 ELSE 100 END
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
