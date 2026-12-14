ALTER TABLE interview_schedules ADD COLUMN incomplete_reason TEXT;
ALTER TABLE interview_schedules ADD COLUMN incomplete_remarks TEXT;

ALTER TABLE evaluator_profiles ADD COLUMN candidate_switch_permission INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS evaluation_feedback (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL UNIQUE,
  candidate_id TEXT NOT NULL,
  evaluator_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Report Pending', 'Feedback Submitted', 'Under Review', 'Correction Required', 'Additional Information Requested', 'Approved')),
  overall_rating REAL NOT NULL DEFAULT 0,
  recommendation TEXT NOT NULL DEFAULT 'Borderline Fit',
  strengths TEXT NOT NULL DEFAULT '',
  areas_of_improvement TEXT NOT NULL DEFAULT '',
  additional_comments TEXT NOT NULL DEFAULT '',
  conclusion TEXT NOT NULL DEFAULT '',
  current_version INTEGER NOT NULL DEFAULT 1,
  is_locked INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT,
  submitted_by TEXT,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evaluation_feedback_skill_ratings (
  id TEXT PRIMARY KEY,
  feedback_id TEXT NOT NULL,
  skill_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  remarks TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (feedback_id) REFERENCES evaluation_feedback(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evaluation_feedback_versions (
  id TEXT PRIMARY KEY,
  feedback_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  submitted_by TEXT,
  submitted_at TEXT NOT NULL,
  review_action TEXT,
  reviewer_name TEXT,
  review_comments TEXT,
  reviewed_at TEXT,
  FOREIGN KEY (feedback_id) REFERENCES evaluation_feedback(id) ON DELETE CASCADE,
  UNIQUE(feedback_id, version)
);

CREATE TABLE IF NOT EXISTS evaluator_candidate_switch_permissions (
  evaluator_id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evaluator_candidate_switch_history (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  interview_id TEXT NOT NULL,
  original_evaluator_id TEXT NOT NULL,
  replacement_evaluator_id TEXT NOT NULL,
  initiated_by_user_id TEXT,
  reason TEXT NOT NULL,
  switched_at TEXT NOT NULL,
  audit_details TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (original_evaluator_id) REFERENCES evaluator_profiles(id),
  FOREIGN KEY (replacement_evaluator_id) REFERENCES evaluator_profiles(id)
);

CREATE TABLE IF NOT EXISTS tech_evaluation_sheets (
  id TEXT PRIMARY KEY,
  evaluation_id TEXT NOT NULL UNIQUE,
  candidate_id TEXT NOT NULL,
  evaluator_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Draft', 'Submitted')),
  criteria_json TEXT NOT NULL DEFAULT '[]',
  images_json TEXT NOT NULL DEFAULT '[]',
  overall_rating REAL NOT NULL DEFAULT 0,
  submitted_at TEXT,
  submitted_by TEXT,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (evaluation_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);
