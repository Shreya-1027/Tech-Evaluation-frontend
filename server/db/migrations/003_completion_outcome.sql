-- 003_completion_outcome.sql
-- Store whether a completed interview finished successfully or was incomplete with a reason

PRAGMA foreign_keys = ON;

ALTER TABLE interview_schedules ADD COLUMN completion_outcome TEXT;
ALTER TABLE interview_schedules ADD COLUMN incomplete_reason TEXT;
