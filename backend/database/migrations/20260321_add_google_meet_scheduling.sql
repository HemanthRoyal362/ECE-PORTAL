-- Per-user Google OAuth tokens (for Calendar API)
CREATE TABLE IF NOT EXISTS user_google_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  access_token TEXT NULL,
  refresh_token TEXT NOT NULL,
  token_expiry TIMESTAMP NULL,
  scope TEXT NULL,
  google_email VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_google_tokens_user ON user_google_tokens(user_id);

-- New columns on mentorship requests for meet scheduling
ALTER TABLE alumni_mentorship_requests
  ADD COLUMN IF NOT EXISTS meet_link VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS calendar_event_id VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMP NULL,
  ADD COLUMN IF NOT EXISTS scheduled_duration_minutes INTEGER NULL,
  ADD COLUMN IF NOT EXISTS meeting_topic TEXT NULL;
