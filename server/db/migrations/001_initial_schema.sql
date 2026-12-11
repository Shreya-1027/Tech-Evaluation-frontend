-- 001_initial_schema.sql
-- Technical Evaluator Management Application Schema

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('MAIN_ADMIN', 'RECRUITER', 'EVALUATOR_ADMIN', 'EVALUATOR', 'FINANCE_AUDITOR')),
  active INTEGER NOT NULL DEFAULT 1,
  avatar_initials TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  assigned_departments_json TEXT NOT NULL DEFAULT '[]',
  assigned_teams_json TEXT NOT NULL DEFAULT '[]',
  assigned_clients_json TEXT NOT NULL DEFAULT '[]',
  assigned_markets_json TEXT NOT NULL DEFAULT '[]',
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  last_active TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluator_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  employee_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  contact_number TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT 'Backend Engineering',
  team TEXT NOT NULL DEFAULT 'Core APIs',
  market TEXT NOT NULL DEFAULT 'Domestic' CHECK (market IN ('Domestic', 'US', 'UK')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  overall_experience_years REAL NOT NULL DEFAULT 0,
  expertise_level TEXT NOT NULL DEFAULT 'Advanced' CHECK (expertise_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
  working_days_json TEXT NOT NULL DEFAULT '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
  working_hours_start TEXT NOT NULL DEFAULT '09:30',
  working_hours_end TEXT NOT NULL DEFAULT '18:30',
  availability_status TEXT NOT NULL DEFAULT 'Available' CHECK (availability_status IN ('Available', 'Unavailable', 'Busy')),
  max_weekly_load INTEGER NOT NULL DEFAULT 8,
  current_load INTEGER NOT NULL DEFAULT 0,
  rate_per_evaluation REAL NOT NULL DEFAULT 3200,
  currency TEXT NOT NULL DEFAULT 'INR',
  rating REAL NOT NULL DEFAULT 4.8,
  completed_count INTEGER NOT NULL DEFAULT 0,
  bio TEXT NOT NULL DEFAULT '',
  timesheet_access TEXT NOT NULL DEFAULT 'write' CHECK (timesheet_access IN ('read', 'write')),
  timesheet_access_updated_by TEXT,
  timesheet_access_updated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_evaluator_profiles_status ON evaluator_profiles(availability_status);
CREATE INDEX IF NOT EXISTS idx_evaluator_profiles_user ON evaluator_profiles(user_id);

CREATE TABLE IF NOT EXISTS skills_master (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  proficiency_levels_json TEXT NOT NULL DEFAULT '["Beginner","Intermediate","Advanced","Expert"]',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS evaluator_skillsets (
  id TEXT PRIMARY KEY,
  evaluator_id TEXT NOT NULL,
  skill_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Backend',
  experience_years REAL NOT NULL CHECK (experience_years >= 0),
  expertise_level TEXT NOT NULL CHECK (expertise_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
  is_primary INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (evaluator_id, skill_name),
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_evaluator_skillsets_eval ON evaluator_skillsets(evaluator_id);
CREATE INDEX IF NOT EXISTS idx_evaluator_skillsets_skill ON evaluator_skillsets(skill_name);

CREATE TABLE IF NOT EXISTS skillset_preferences (
  id TEXT PRIMARY KEY,
  evaluator_id TEXT NOT NULL,
  skillset_id TEXT NOT NULL UNIQUE,
  preference_rank INTEGER NOT NULL CHECK (preference_rank >= 1),
  updated_at TEXT NOT NULL,
  UNIQUE (evaluator_id, preference_rank),
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (skillset_id) REFERENCES evaluator_skillsets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_skillset_preferences_eval ON skillset_preferences(evaluator_id, preference_rank);

CREATE TABLE IF NOT EXISTS evaluator_availability (
  id TEXT PRIMARY KEY,
  evaluator_id TEXT NOT NULL,
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_available INTEGER NOT NULL DEFAULT 1,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  updated_at TEXT NOT NULL,
  UNIQUE (evaluator_id, day_of_week),
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evaluator_blocked_slots (
  id TEXT PRIMARY KEY,
  evaluator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  slot_type TEXT NOT NULL CHECK (slot_type IN ('available', 'unavailable', 'leave', 'holiday', 'booked')),
  start_iso TEXT NOT NULL,
  end_iso TEXT NOT NULL,
  recurring TEXT NOT NULL DEFAULT 'none' CHECK (recurring IN ('none', 'weekly')),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  evaluation_id TEXT,
  reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_blocked_slots_eval_window ON evaluator_blocked_slots(evaluator_id, start_iso, end_iso);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  market TEXT NOT NULL DEFAULT 'Domestic' CHECK (market IN ('Domestic', 'US', 'UK')),
  industry TEXT NOT NULL DEFAULT 'Technology',
  account_manager TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  active_roles INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS candidates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  applied_position TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Backend Engineering',
  team TEXT NOT NULL DEFAULT 'Core APIs',
  market TEXT NOT NULL DEFAULT 'Domestic' CHECK (market IN ('Domestic', 'US', 'UK')),
  required_experience_years REAL NOT NULL DEFAULT 3,
  interview_duration_mins INTEGER NOT NULL DEFAULT 60,
  preferred_date TEXT,
  preferred_time TEXT,
  job_description TEXT NOT NULL DEFAULT '',
  resume_name TEXT NOT NULL DEFAULT '',
  resume_text TEXT NOT NULL DEFAULT '',
  evaluation_status TEXT NOT NULL DEFAULT 'Draft',
  current_company TEXT NOT NULL DEFAULT '',
  notice_period TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  recruiter_id TEXT DEFAULT '',
  recruiter_name TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_candidates_client ON candidates(client_id);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON candidates(evaluation_status);

CREATE TABLE IF NOT EXISTS candidate_required_skillsets (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  skill_name TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 1,
  min_experience_years REAL NOT NULL DEFAULT 0,
  UNIQUE (candidate_id, skill_name),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_candidate_req_skills_cand ON candidate_required_skillsets(candidate_id);

CREATE TABLE IF NOT EXISTS interview_schedules (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  evaluator_id TEXT,
  client_id TEXT NOT NULL,
  applied_position TEXT NOT NULL,
  required_skills_json TEXT NOT NULL DEFAULT '[]',
  required_experience_years REAL NOT NULL DEFAULT 3,
  duration_mins INTEGER NOT NULL DEFAULT 60,
  scheduled_start TEXT,
  scheduled_end TEXT,
  buffer_mins INTEGER NOT NULL DEFAULT 15,
  buffer_end TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  meeting_platform TEXT CHECK (meeting_platform IS NULL OR meeting_platform IN ('Zoom', 'Microsoft Teams', 'Google Meet')),
  meeting_link TEXT,
  meeting_external_id TEXT,
  status TEXT NOT NULL DEFAULT 'Evaluation Requested',
  instructions TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  cancellation_reason TEXT,
  priority TEXT NOT NULL DEFAULT 'Standard' CHECK (priority IN ('Standard', 'Priority', 'Urgent')),
  workflow_step_index INTEGER NOT NULL DEFAULT 1,
  requested_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_interview_schedules_eval_time ON interview_schedules(evaluator_id, scheduled_start, scheduled_end);
CREATE INDEX IF NOT EXISTS idx_interview_schedules_cand ON interview_schedules(candidate_id);
CREATE INDEX IF NOT EXISTS idx_interview_schedules_status ON interview_schedules(status);

CREATE TABLE IF NOT EXISTS evaluator_recommendations (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  interview_id TEXT,
  evaluator_id TEXT NOT NULL,
  total_score REAL NOT NULL,
  skill_match_score REAL NOT NULL,
  experience_score REAL NOT NULL,
  preference_score REAL NOT NULL,
  availability_score REAL NOT NULL,
  next_available_slot TEXT,
  reason TEXT NOT NULL,
  is_eligible INTEGER NOT NULL DEFAULT 1,
  disqualifier_reason TEXT,
  calculated_at TEXT NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_recommendations_cand ON evaluator_recommendations(candidate_id, total_score DESC);

CREATE TABLE IF NOT EXISTS interview_assignments (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  evaluator_id TEXT NOT NULL,
  assigned_by_user_id TEXT NOT NULL,
  recommendation_score REAL,
  is_manual_override INTEGER NOT NULL DEFAULT 0,
  override_reason TEXT,
  assigned_at TEXT NOT NULL,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_assignments_interview ON interview_assignments(interview_id);

CREATE TABLE IF NOT EXISTS meeting_integrations (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('Zoom', 'Microsoft Teams', 'Google Meet')),
  provider_status TEXT NOT NULL CHECK (provider_status IN ('Connected', 'Not Configured', 'Manual Fallback', 'Error')),
  external_meeting_id TEXT,
  join_url TEXT,
  host_url TEXT,
  passcode TEXT,
  is_manual_fallback INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interview_transcripts (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL UNIQUE,
  candidate_id TEXT NOT NULL,
  evaluator_id TEXT,
  provider TEXT NOT NULL DEFAULT 'diarized-engine',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Draft Review', 'Finalized', 'Failed')),
  consent_obtained INTEGER NOT NULL DEFAULT 0,
  consent_timestamp TEXT,
  raw_utterances_json TEXT NOT NULL DEFAULT '[]',
  summary_notes TEXT NOT NULL DEFAULT '',
  edit_history_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  finalized_at TEXT,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_transcripts_eval ON interview_transcripts(evaluator_id);

CREATE TABLE IF NOT EXISTS transcript_questions (
  id TEXT PRIMARY KEY,
  transcript_id TEXT NOT NULL,
  parent_question_id TEXT,
  question_number TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  question_timestamp TEXT NOT NULL,
  speaker_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Answered' CHECK (status IN ('Answered', 'Unanswered', 'Partial', 'Clarification')),
  original_text TEXT NOT NULL,
  is_edited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (transcript_id) REFERENCES interview_transcripts(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_question_id) REFERENCES transcript_questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_transcript_questions_tid ON transcript_questions(transcript_id, display_order);

CREATE TABLE IF NOT EXISTS transcript_answers (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  answer_text TEXT NOT NULL,
  answer_start_timestamp TEXT NOT NULL,
  answer_end_timestamp TEXT NOT NULL,
  answer_duration_secs INTEGER NOT NULL DEFAULT 0,
  speaker_name TEXT NOT NULL,
  original_text TEXT NOT NULL,
  is_edited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (question_id) REFERENCES transcript_questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_transcript_answers_qid ON transcript_answers(question_id);

CREATE TABLE IF NOT EXISTS interview_recordings (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL,
  transcript_id TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  duration_secs INTEGER NOT NULL DEFAULT 0,
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  consent_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (transcript_id) REFERENCES interview_transcripts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  interview_id TEXT,
  evaluator_id TEXT NOT NULL,
  client_id TEXT,
  client_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('interview', 'buffer', 'available', 'unavailable', 'leave', 'holiday')),
  start_iso TEXT NOT NULL,
  end_iso TEXT NOT NULL,
  status TEXT NOT NULL,
  meeting_platform TEXT,
  meeting_link TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (interview_id) REFERENCES interview_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES evaluator_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_eval_range ON calendar_events(evaluator_id, start_iso, end_iso);
CREATE INDEX IF NOT EXISTS idx_calendar_events_interview ON calendar_events(interview_id);

CREATE TABLE IF NOT EXISTS scheduling_configurations (
  id TEXT PRIMARY KEY,
  buffer_minutes INTEGER NOT NULL DEFAULT 15 CHECK (buffer_minutes >= 0 AND buffer_minutes <= 120),
  default_interview_duration_mins INTEGER NOT NULL DEFAULT 60 CHECK (default_interview_duration_mins >= 15 AND default_interview_duration_mins <= 240),
  skill_weight INTEGER NOT NULL DEFAULT 40,
  experience_weight INTEGER NOT NULL DEFAULT 25,
  preference_weight INTEGER NOT NULL DEFAULT 15,
  availability_weight INTEGER NOT NULL DEFAULT 20,
  default_meeting_platform TEXT NOT NULL DEFAULT 'Zoom' CHECK (default_meeting_platform IN ('Zoom', 'Microsoft Teams', 'Google Meet')),
  stt_provider TEXT NOT NULL DEFAULT 'diarized-engine' CHECK (stt_provider IN ('deepgram', 'openai', 'azure', 'diarized-engine')),
  require_recording_consent INTEGER NOT NULL DEFAULT 1,
  conflict_lock INTEGER NOT NULL DEFAULT 1,
  auto_reminder_hours INTEGER NOT NULL DEFAULT 24,
  updated_by TEXT NOT NULL DEFAULT 'System',
  updated_at TEXT NOT NULL,
  CHECK (skill_weight + experience_weight + preference_weight + availability_weight = 100)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  record_reference TEXT NOT NULL,
  previous_value TEXT NOT NULL DEFAULT '—',
  updated_value TEXT NOT NULL DEFAULT '—',
  details TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON audit_logs(module);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL,
  target_roles_json TEXT NOT NULL DEFAULT '[]',
  target_user_id TEXT,
  related_path TEXT NOT NULL DEFAULT '/dashboard',
  related_record_id TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  email_status TEXT NOT NULL DEFAULT 'Delivered',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
