-- Migration: Add Gallery Narration Support
-- Description: Enables creators to record audio narration over Gallery slideshows with navigation timeline sync
-- Updated: 2026-01-13 - Forcing migration re-run on Railway staging

-- ============================================================================
-- 1. Create gallery_narrations table
-- ============================================================================

CREATE TABLE gallery_narrations (
  id SERIAL PRIMARY KEY,
  memrybox_id VARCHAR(100) NOT NULL REFERENCES memryboxes(id) ON DELETE CASCADE,

  -- Audio file storage
  storage_id TEXT NOT NULL,              -- R2/GCS path to narration audio
  file_name VARCHAR(255) NOT NULL,       -- Original filename
  file_size INTEGER NOT NULL,            -- Bytes
  duration INTEGER NOT NULL,             -- Seconds
  mime_type VARCHAR(100),                -- audio/webm, audio/mp4, etc.

  -- Navigation timeline (JSON array of {timestamp: number, slideIndex: number})
  navigation_timeline JSONB NOT NULL,

  -- Metadata
  created_by VARCHAR(255) NOT NULL,      -- User address who recorded
  created_at TIMESTAMPTZ DEFAULT NOW(),

  -- Constraints: One narration per MemryBox
  UNIQUE(memrybox_id)
);

-- Index for fast lookups by memrybox_id
CREATE INDEX idx_gallery_narrations_memrybox ON gallery_narrations(memrybox_id);

-- Constraint: Only Gallery MemryBoxes (visibility_mode = 'public') can have narrations
-- Note: This check is enforced in application logic rather than DB constraint
-- to avoid circular dependency issues with memryboxes table

COMMENT ON TABLE gallery_narrations IS
'Stores audio narration files and navigation timelines for Gallery MemryBoxes. One narration per box.';

COMMENT ON COLUMN gallery_narrations.navigation_timeline IS
'JSONB array of navigation events: [{"timestamp": 0, "slideIndex": 0}, {"timestamp": 5000, "slideIndex": 1}, ...]';


-- ============================================================================
-- 2. Add narration_locked column to memryboxes
-- ============================================================================

ALTER TABLE memryboxes
ADD COLUMN narration_locked BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN memryboxes.narration_locked IS
'When true, memory arrangement is locked (no add/remove/reorder). Set after narration is recorded.';


-- ============================================================================
-- Rollback script (for reference)
-- ============================================================================
-- To rollback this migration, run:
-- DROP TABLE gallery_narrations;
-- ALTER TABLE memryboxes DROP COLUMN narration_locked;
