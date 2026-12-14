ALTER TABLE evaluator_profiles ADD COLUMN employment_type TEXT NOT NULL DEFAULT 'Full-Time'
  CHECK (employment_type IN ('Full-Time', 'Freelance'));
ALTER TABLE evaluator_profiles ADD COLUMN working_shift TEXT NOT NULL DEFAULT 'Domestic Day Shift';
ALTER TABLE evaluator_profiles ADD COLUMN highest_qualification TEXT NOT NULL DEFAULT '';
ALTER TABLE evaluator_profiles ADD COLUMN specialization TEXT NOT NULL DEFAULT '';
ALTER TABLE evaluator_profiles ADD COLUMN certifications_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE evaluator_profiles ADD COLUMN max_interviews_per_day INTEGER NOT NULL DEFAULT 4;
ALTER TABLE evaluator_profiles ADD COLUMN profile_status TEXT NOT NULL DEFAULT 'Active'
  CHECK (profile_status IN ('Active', 'Inactive'));

ALTER TABLE candidates ADD COLUMN submission_held INTEGER NOT NULL DEFAULT 0;
ALTER TABLE candidates ADD COLUMN hold_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE candidates ADD COLUMN held_by_user_id TEXT;
ALTER TABLE candidates ADD COLUMN held_by_name TEXT;
ALTER TABLE candidates ADD COLUMN held_at TEXT;
ALTER TABLE candidates ADD COLUMN released_at TEXT;
ALTER TABLE candidates ADD COLUMN released_by_name TEXT;

ALTER TABLE clients ADD COLUMN display_color TEXT NOT NULL DEFAULT '#64748B';

CREATE TABLE IF NOT EXISTS candidate_submission_hold_history (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('Held', 'Released')),
  reason TEXT NOT NULL DEFAULT '',
  performed_by_user_id TEXT NOT NULL,
  performed_by_name TEXT NOT NULL,
  performed_at TEXT NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (performed_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
);
