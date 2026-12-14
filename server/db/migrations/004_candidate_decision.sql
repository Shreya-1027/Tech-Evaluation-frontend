-- 004_candidate_decision.sql
-- Store candidate outcome decision (Selected / Rejected) for Completed interviews

PRAGMA foreign_keys = ON;

ALTER TABLE interview_schedules ADD COLUMN candidate_decision TEXT;
