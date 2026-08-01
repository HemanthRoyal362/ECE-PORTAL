-- PostgreSQL / Supabase migration
CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email_notifications SMALLINT NOT NULL DEFAULT 1,
  announcement_alerts SMALLINT NOT NULL DEFAULT 1,
  attendance_reminders SMALLINT NOT NULL DEFAULT 1,
  grade_updates SMALLINT NOT NULL DEFAULT 1,
  two_factor_auth SMALLINT NOT NULL DEFAULT 0,
  session_timeout_minutes SMALLINT NOT NULL DEFAULT 30,
  login_alerts SMALLINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
