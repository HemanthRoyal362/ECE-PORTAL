CREATE TABLE IF NOT EXISTS subject_attendance_summary (
  id SERIAL PRIMARY KEY,
  student_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id INT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  total_classes INT NOT NULL DEFAULT 0,
  attended_classes INT NOT NULL DEFAULT 0,
  attendance_percentage NUMERIC(5, 2),
  reporting_period_start DATE NULL,
  reporting_period_end DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS total_classes INT NOT NULL DEFAULT 0;

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS attended_classes INT NOT NULL DEFAULT 0;

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS attendance_percentage NUMERIC(5, 2);

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS reporting_period_start DATE NULL;

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS reporting_period_end DATE NULL;

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE subject_attendance_summary
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS idx_subject_attendance_summary_student_subject
  ON subject_attendance_summary (student_id, subject_id);

CREATE INDEX IF NOT EXISTS idx_subject_attendance_summary_subject
  ON subject_attendance_summary (subject_id);

CREATE INDEX IF NOT EXISTS idx_subject_attendance_summary_reporting_period
  ON subject_attendance_summary (reporting_period_start, reporting_period_end);
