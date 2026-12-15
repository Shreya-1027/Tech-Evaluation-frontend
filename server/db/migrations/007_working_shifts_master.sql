-- 007_working_shifts_master.sql
-- Unify Main Admin Shift Master (code, market, per-day timings) in backend SQLite

ALTER TABLE working_shifts ADD COLUMN code TEXT NOT NULL DEFAULT '';
ALTER TABLE working_shifts ADD COLUMN market TEXT NOT NULL DEFAULT 'Domestic';
ALTER TABLE working_shifts ADD COLUMN day_timings_json TEXT NOT NULL DEFAULT '{}';
