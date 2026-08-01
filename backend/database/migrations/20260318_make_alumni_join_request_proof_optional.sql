-- PostgreSQL / Supabase migration
ALTER TABLE alumni_join_requests
  ALTER COLUMN proof_key DROP NOT NULL,
  ALTER COLUMN proof_name DROP NOT NULL,
  ALTER COLUMN proof_type DROP NOT NULL;
