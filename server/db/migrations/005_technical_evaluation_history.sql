CREATE TABLE IF NOT EXISTS tech_evaluation_sheet_versions (
  id TEXT PRIMARY KEY, sheet_id TEXT NOT NULL, version INTEGER NOT NULL,
  criteria_json TEXT NOT NULL, images_json TEXT NOT NULL DEFAULT '[]',
  overall_rating REAL NOT NULL, submitted_by_user_id TEXT, submitted_by TEXT NOT NULL,
  submitted_at TEXT NOT NULL, status TEXT NOT NULL,
  UNIQUE(sheet_id, version),
  FOREIGN KEY(sheet_id) REFERENCES tech_evaluation_sheets(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS tech_evaluation_sheet_actions (
  id TEXT PRIMARY KEY, sheet_id TEXT NOT NULL, version INTEGER NOT NULL,
  action TEXT NOT NULL, comments TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL, user_name TEXT NOT NULL, user_role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(sheet_id) REFERENCES tech_evaluation_sheets(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tech_sheet_versions ON tech_evaluation_sheet_versions(sheet_id, version);
CREATE INDEX IF NOT EXISTS idx_tech_sheet_actions ON tech_evaluation_sheet_actions(sheet_id, created_at);
