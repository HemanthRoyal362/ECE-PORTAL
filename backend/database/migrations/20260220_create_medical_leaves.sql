-- PostgreSQL / Supabase migration
CREATE TABLE IF NOT EXISTS medical_leaves (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_reason VARCHAR(255) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  attachment_key VARCHAR(255) NOT NULL,
  attachment_name VARCHAR(255) NOT NULL,
  attachment_type VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  approved_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS idx_medical_leaves_student_status
  ON medical_leaves(student_id, status);
CREATE INDEX IF NOT EXISTS idx_medical_leaves_status
  ON medical_leaves(status);
