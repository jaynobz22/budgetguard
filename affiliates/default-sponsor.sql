-- BudgetGuard Neon ONLY. Run AFTER affiliates/setup.sql.
-- Preserves existing sponsors, earnings and payouts. Identifies owner by email only.
BEGIN;
DO $check$
BEGIN
 IF (SELECT COUNT(*) FROM bg_users WHERE LOWER(TRIM(email))='jdabblogger@gmail.com')<>1 THEN
  RAISE EXCEPTION 'Exactly one existing owner account jdabblogger@gmail.com is required. No referrals changed.';
 END IF;
 IF EXISTS(SELECT 1 FROM bg_users WHERE LOWER(TRIM(email))='jdabblogger@gmail.com' AND sponsor_id IS NOT NULL) THEN
  RAISE EXCEPTION 'Owner must have no sponsor before enabling default referrals. Review owner connection first.';
 END IF;
END $check$;
-- This is a one-time backfill. Existing referral connections remain unchanged.
UPDATE bg_users u SET sponsor_id=owner.id
FROM bg_users owner
WHERE LOWER(TRIM(owner.email))='jdabblogger@gmail.com'
 AND u.sponsor_id IS NULL AND u.id<>owner.id;
-- Also covers signups through older deployed Worker versions.
CREATE OR REPLACE FUNCTION bg_default_sponsor() RETURNS TRIGGER LANGUAGE plpgsql AS $fn$
BEGIN
 IF LOWER(TRIM(NEW.email))='jdabblogger@gmail.com' THEN
  NEW.sponsor_id:=NULL;
 ELSIF NEW.sponsor_id IS NULL THEN
  SELECT id INTO NEW.sponsor_id FROM bg_users WHERE LOWER(TRIM(email))='jdabblogger@gmail.com';
  IF NEW.sponsor_id IS NULL THEN
   RAISE EXCEPTION 'Default referral owner account is unavailable';
  END IF;
 END IF;
 RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS bg_registration_sponsor ON bg_users;
CREATE TRIGGER bg_registration_sponsor BEFORE INSERT ON bg_users FOR EACH ROW EXECUTE FUNCTION bg_default_sponsor();
COMMIT;
-- Check assignments without changing anything:
SELECT owner.email,COUNT(u.id) AS direct_referrals
FROM bg_users owner LEFT JOIN bg_users u ON u.sponsor_id=owner.id
WHERE LOWER(TRIM(owner.email))='jdabblogger@gmail.com' GROUP BY owner.email;
