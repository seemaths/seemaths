ALTER TABLE assignments_portal.participants
  ADD COLUMN IF NOT EXISTS exam_started_at BIGINT,
  ADD COLUMN IF NOT EXISTS exam_attempted INTEGER NOT NULL DEFAULT 0;
