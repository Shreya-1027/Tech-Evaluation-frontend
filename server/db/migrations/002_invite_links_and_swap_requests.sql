-- 002_invite_links_and_swap_requests.sql
-- Support Recruiter -> Tech Evaluator Admin -> Evaluator invite link propagation
-- and Evaluator Swap Request workflow

PRAGMA foreign_keys = ON;

ALTER TABLE candidates ADD COLUMN recruiter_invite_link TEXT;
ALTER TABLE candidates ADD COLUMN recruiter_invite_platform TEXT;

ALTER TABLE interview_schedules ADD COLUMN recruiter_invite_link TEXT;
ALTER TABLE interview_schedules ADD COLUMN invite_sent_by TEXT;
ALTER TABLE interview_schedules ADD COLUMN invite_forwarded_by TEXT;
ALTER TABLE interview_schedules ADD COLUMN invite_forwarded_at TEXT;

CREATE TABLE IF NOT EXISTS evaluator_swap_requests (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  requested_by_evaluator_id TEXT NOT NULL,
  requested_by_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Admin Review' CHECK (status IN ('Pending Admin Review', 'Approved', 'Declined', 'Completed')),
  admin_notes TEXT,
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by_evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_swap_requests_interview ON evaluator_swap_requests(interview_id, status);
CREATE INDEX IF NOT EXISTS idx_swap_requests_evaluator ON evaluator_swap_requests(requested_by_evaluator_id);
