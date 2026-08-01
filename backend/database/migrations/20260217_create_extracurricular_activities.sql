-- PostgreSQL / Supabase migration
CREATE TABLE IF NOT EXISTS extracurricular_activities (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_name VARCHAR(255) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  proof_key VARCHAR(255) NOT NULL,
  proof_name VARCHAR(255) NOT NULL,
  proof_type VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  approved_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_extracurricular_student_status
  ON extracurricular_activities(student_id, status);
CREATE INDEX IF NOT EXISTS idx_extracurricular_status
  ON extracurricular_activities(status);
