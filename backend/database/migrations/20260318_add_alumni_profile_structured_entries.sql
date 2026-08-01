-- PostgreSQL / Supabase migration
ALTER TABLE alumni_profiles
  ADD COLUMN IF NOT EXISTS achievement_entries TEXT NULL,
  ADD COLUMN IF NOT EXISTS experience_entries TEXT NULL,
  ADD COLUMN IF NOT EXISTS education_entries TEXT NULL;
