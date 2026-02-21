-- Migration: 002_storage_quotas.sql
-- Description: Add storage quota tracking to MemryBoxes
-- Created: Dec 2025
--
-- This migration adds:
-- 1. storage_used column to track current usage per MemryBox
-- 2. storage_quota column for per-box quota (default 5GB)
-- 3. Updates file_size to BIGINT to support files >2GB
-- 4. Helper function to recalculate storage

-- Add storage tracking columns to memryboxes table
ALTER TABLE memryboxes
ADD COLUMN IF NOT EXISTS storage_used BIGINT DEFAULT 0;

ALTER TABLE memryboxes
ADD COLUMN IF NOT EXISTS storage_quota BIGINT DEFAULT 5368709120; -- 5GB in bytes

-- Add index for efficient quota queries
CREATE INDEX IF NOT EXISTS idx_memryboxes_storage_used ON memryboxes(storage_used);

-- Ensure file_size can handle large files (>2GB)
-- Note: This may fail if column already exists as BIGINT, which is fine
DO $$
BEGIN
  ALTER TABLE memories ALTER COLUMN file_size TYPE BIGINT;
EXCEPTION
  WHEN others THEN
    -- Column might already be BIGINT or not exist
    NULL;
END $$;

-- Also update audio_file_size to BIGINT
DO $$
BEGIN
  ALTER TABLE memories ALTER COLUMN audio_file_size TYPE BIGINT;
EXCEPTION
  WHEN others THEN
    NULL;
END $$;

-- Function to recalculate storage for a MemryBox
-- Useful for data consistency checks
CREATE OR REPLACE FUNCTION recalculate_memrybox_storage(box_id VARCHAR(100))
RETURNS BIGINT AS $$
DECLARE
  total_size BIGINT;
BEGIN
  SELECT COALESCE(SUM(COALESCE(file_size, 0)), 0) + COALESCE(SUM(COALESCE(audio_file_size, 0)), 0)
  INTO total_size
  FROM memories
  WHERE memrybox_id = box_id;

  UPDATE memryboxes
  SET storage_used = total_size
  WHERE id = box_id;

  RETURN total_size;
END;
$$ LANGUAGE plpgsql;

-- Function to recalculate storage for ALL MemryBoxes
-- Run this once after migration to initialize storage_used values
CREATE OR REPLACE FUNCTION recalculate_all_storage()
RETURNS TABLE(box_id VARCHAR(100), storage BIGINT) AS $$
BEGIN
  RETURN QUERY
  UPDATE memryboxes m
  SET storage_used = (
    SELECT COALESCE(SUM(COALESCE(file_size, 0)), 0) + COALESCE(SUM(COALESCE(audio_file_size, 0)), 0)
    FROM memories
    WHERE memrybox_id = m.id
  )
  RETURNING m.id, m.storage_used;
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON COLUMN memryboxes.storage_used IS 'Total bytes used by all memories in this MemryBox';
COMMENT ON COLUMN memryboxes.storage_quota IS 'Maximum bytes allowed (default 5GB = 5368709120)';
COMMENT ON FUNCTION recalculate_memrybox_storage IS 'Recalculate and update storage_used for a single MemryBox';
COMMENT ON FUNCTION recalculate_all_storage IS 'Recalculate storage_used for all MemryBoxes (run after migration)';

-- Initialize storage_used for existing MemryBoxes
SELECT recalculate_all_storage();
