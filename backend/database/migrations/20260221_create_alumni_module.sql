-- PostgreSQL / Supabase migration for Alumni module v1

-- Ensure alumni_profiles exists and is aligned for v1 workflows
CREATE TABLE IF NOT EXISTS alumni_profiles (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company VARCHAR(255) NULL,
  position VARCHAR(255) NULL,
  graduation_year INTEGER NULL,
  field_of_study VARCHAR(255) NULL,
  location VARCHAR(255) NULL,
  bio TEXT NULL,
  linkedin VARCHAR(255) NULL,
  github VARCHAR(255) NULL,
  website VARCHAR(255) NULL,
  achievements TEXT NULL,
  skills TEXT NULL,
  work_experience TEXT NULL,
  education TEXT NULL,
  achievement_entries TEXT NULL,
  experience_entries TEXT NULL,
  education_entries TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_alumni_profiles_user_id'
  ) THEN
    ALTER TABLE alumni_profiles
    ADD CONSTRAINT uq_alumni_profiles_user_id UNIQUE (user_id);
  END IF;
END $$;

ALTER TABLE alumni_profiles
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(32) NOT NULL DEFAULT 'pending_verification',
  ADD COLUMN IF NOT EXISTS verified_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP NULL,
  ADD COLUMN IF NOT EXISTS is_available_for_mentoring SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS contact_visibility VARCHAR(32) NOT NULL DEFAULT 'opt_in',
  ADD COLUMN IF NOT EXISTS profile_visibility VARCHAR(64) NOT NULL DEFAULT 'visible_to_students_staff',
  ADD COLUMN IF NOT EXISTS domains TEXT NULL,
  ADD COLUMN IF NOT EXISTS years_experience INTEGER NULL,
  ADD COLUMN IF NOT EXISTS allow_email SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allow_phone SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS achievement_entries TEXT NULL,
  ADD COLUMN IF NOT EXISTS experience_entries TEXT NULL,
  ADD COLUMN IF NOT EXISTS education_entries TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_alumni_profiles_verification_status
  ON alumni_profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_verified_by
  ON alumni_profiles(verified_by);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_mentoring
  ON alumni_profiles(is_available_for_mentoring);

-- External join requests for non-portal alumni
CREATE TABLE IF NOT EXISTS alumni_join_requests (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  graduation_year INTEGER NOT NULL,
  department VARCHAR(100) NOT NULL,
  roll_or_id_number VARCHAR(100) NOT NULL,
  current_company VARCHAR(255) NULL,
  current_position VARCHAR(255) NULL,
  location VARCHAR(255) NULL,
  linkedin_url VARCHAR(255) NULL,
  note TEXT NULL,
  proof_key VARCHAR(255) NULL,
  proof_name VARCHAR(255) NULL,
  proof_type VARCHAR(100) NULL,
  matched_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  reviewed_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMP NULL,
  review_notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_alumni_join_requests_status
  ON alumni_join_requests(status);
CREATE INDEX IF NOT EXISTS idx_alumni_join_requests_email
  ON alumni_join_requests(email);
CREATE INDEX IF NOT EXISTS idx_alumni_join_requests_matched_user
  ON alumni_join_requests(matched_user_id);

-- Student mentorship request lifecycle
CREATE TABLE IF NOT EXISTS alumni_mentorship_requests (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alumni_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  responded_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  responded_at TIMESTAMP NULL,
  schedule_notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_alumni_mentorship_requests_student
  ON alumni_mentorship_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_alumni_mentorship_requests_alumni
  ON alumni_mentorship_requests(alumni_id);
CREATE INDEX IF NOT EXISTS idx_alumni_mentorship_requests_status
  ON alumni_mentorship_requests(status);

-- Alumni job posts
CREATE TABLE IF NOT EXISTS alumni_jobs (
  id SERIAL PRIMARY KEY,
  alumni_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  company VARCHAR(255) NOT NULL,
  location VARCHAR(255) NULL,
  job_type VARCHAR(50) NULL,
  experience_level VARCHAR(100) NULL,
  description TEXT NOT NULL,
  apply_url VARCHAR(500) NULL,
  referral_open SMALLINT NOT NULL DEFAULT 1,
  status VARCHAR(20) NOT NULL DEFAULT 'published',
  closes_at DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_alumni_jobs_alumni
  ON alumni_jobs(alumni_id);
CREATE INDEX IF NOT EXISTS idx_alumni_jobs_status
  ON alumni_jobs(status);

-- Student referral requests against alumni jobs
CREATE TABLE IF NOT EXISTS alumni_referral_requests (
  id SERIAL PRIMARY KEY,
  job_id INTEGER NOT NULL REFERENCES alumni_jobs(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alumni_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_url VARCHAR(500) NULL,
  note TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  response_note TEXT NULL,
  responded_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  responded_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_alumni_referral_requests_job_student'
  ) THEN
    ALTER TABLE alumni_referral_requests
    ADD CONSTRAINT uq_alumni_referral_requests_job_student UNIQUE (job_id, student_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_alumni_referral_requests_student
  ON alumni_referral_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_alumni_referral_requests_alumni
  ON alumni_referral_requests(alumni_id);
CREATE INDEX IF NOT EXISTS idx_alumni_referral_requests_status
  ON alumni_referral_requests(status);

-- Alumni events
CREATE TABLE IF NOT EXISTS alumni_events (
  id SERIAL PRIMARY KEY,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  event_type VARCHAR(50) NULL,
  event_mode VARCHAR(20) NULL,
  event_location VARCHAR(255) NULL,
  event_link VARCHAR(500) NULL,
  start_at TIMESTAMP NOT NULL,
  end_at TIMESTAMP NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_alumni_events_creator
  ON alumni_events(created_by);
CREATE INDEX IF NOT EXISTS idx_alumni_events_status
  ON alumni_events(status);
CREATE INDEX IF NOT EXISTS idx_alumni_events_start_at
  ON alumni_events(start_at);

-- RSVP tracking for events
CREATE TABLE IF NOT EXISTS alumni_event_rsvps (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES alumni_events(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_snapshot VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'going',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_alumni_event_rsvps_event_user'
  ) THEN
    ALTER TABLE alumni_event_rsvps
    ADD CONSTRAINT uq_alumni_event_rsvps_event_user UNIQUE (event_id, user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_alumni_event_rsvps_event
  ON alumni_event_rsvps(event_id);
CREATE INDEX IF NOT EXISTS idx_alumni_event_rsvps_user
  ON alumni_event_rsvps(user_id);
CREATE INDEX IF NOT EXISTS idx_alumni_event_rsvps_status
  ON alumni_event_rsvps(status);

-- Non-monetary contribution records
CREATE TABLE IF NOT EXISTS alumni_contributions (
  id SERIAL PRIMARY KEY,
  alumni_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contribution_type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_alumni_contributions_alumni
  ON alumni_contributions(alumni_id);
CREATE INDEX IF NOT EXISTS idx_alumni_contributions_status
  ON alumni_contributions(status);
