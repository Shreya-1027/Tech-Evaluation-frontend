-- 005_evaluator_shifts_and_payroll.sql
-- Admin-assigned Working Shifts (with break times) and Evaluator Payroll structure

CREATE TABLE IF NOT EXISTS working_shifts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  working_days_json TEXT NOT NULL DEFAULT '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
  break_times_json TEXT NOT NULL DEFAULT '[]',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE evaluator_profiles ADD COLUMN shift_id TEXT;
ALTER TABLE evaluator_profiles ADD COLUMN shift_name TEXT NOT NULL DEFAULT 'Day Shift (IST Standard)';
ALTER TABLE evaluator_profiles ADD COLUMN break_times_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE evaluator_profiles ADD COLUMN payroll_type TEXT NOT NULL DEFAULT 'Per Evaluation';
ALTER TABLE evaluator_profiles ADD COLUMN monthly_salary REAL NOT NULL DEFAULT 0;
