-- Run once on existing BudgetGuard databases before deploying Gemini voice registration.
BEGIN;
CREATE TABLE IF NOT EXISTS bg_auth_voice_limits (
  ip_hash TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK(request_count > 0),
  PRIMARY KEY(ip_hash, window_start)
);
COMMIT;
