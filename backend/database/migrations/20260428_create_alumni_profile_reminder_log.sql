-- Tracks when alumni profile update reminder emails were sent
-- so that each alumni receives at most one reminder per 30-day window.

CREATE TABLE IF NOT EXISTS alumni_profile_reminder_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alumni_reminder_log_user_sent
  ON alumni_profile_reminder_log (user_id, sent_at DESC);
