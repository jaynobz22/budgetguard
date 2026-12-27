-- Grant unlimited credits ONLY to jdabblogger@gmail.com, alma.o.arguelles@gmail.com, and lyncanale91@gmail.com.
-- Safe & idempotent: run once via direct connection (DATABASE_URL_UNPOOLED) or Neon SQL Editor.
BEGIN;

ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS unlimited_credits BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE bg_users
SET unlimited_credits = TRUE,
    credits = GREATEST(credits, 999999999)
WHERE LOWER(TRIM(email)) IN ('jdabblogger@gmail.com', 'alma.o.arguelles@gmail.com', 'lyncanale91@gmail.com')
  AND (unlimited_credits = FALSE OR credits < 999999999);

COMMIT;


