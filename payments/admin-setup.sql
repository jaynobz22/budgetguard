-- Run in Neon SQL Editor, once. Never grants admin based on a display name.
BEGIN;
ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS is_payment_admin BOOLEAN NOT NULL DEFAULT FALSE;
DO $admin$
BEGIN
  IF (SELECT COUNT(*) FROM bg_users WHERE LOWER(TRIM(email)) = 'jdabblogger@gmail.com') <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one existing owner account. Register or check the owner email first.';
  END IF;
END $admin$;
UPDATE bg_users SET is_payment_admin = TRUE
WHERE LOWER(TRIM(email)) = 'jdabblogger@gmail.com';
COMMIT;
SELECT email, full_name, is_payment_admin FROM bg_users WHERE LOWER(TRIM(email)) = 'jdabblogger@gmail.com';
