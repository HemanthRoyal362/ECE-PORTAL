-- PostgreSQL / Supabase migration
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS login_otp_hash VARCHAR(255);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS login_otp_expires TIMESTAMP NULL;
