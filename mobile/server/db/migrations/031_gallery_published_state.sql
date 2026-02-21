-- Migration 031: Add published state to Gallery narrations
-- This enables explicit draft/published lifecycle for Gallery Experiences

-- Add published state columns to gallery_narrations
ALTER TABLE gallery_narrations
ADD COLUMN is_published BOOLEAN DEFAULT FALSE,
ADD COLUMN published_at TIMESTAMPTZ DEFAULT NULL,
ADD COLUMN draft_version INTEGER DEFAULT 1;

-- Add index for fetching published narrations efficiently
CREATE INDEX idx_gallery_narrations_published
ON gallery_narrations(memrybox_id, is_published)
WHERE is_published = TRUE;

-- Add published narration ID to memryboxes for quick access
ALTER TABLE memryboxes
ADD COLUMN published_narration_id INTEGER REFERENCES gallery_narrations(id) ON DELETE SET NULL;

-- Migrate existing narrations to published state
-- All existing narrations should be considered published for backward compatibility
UPDATE gallery_narrations
SET is_published = TRUE,
    published_at = created_at
WHERE is_published IS NULL OR is_published = FALSE;

-- Link existing published narrations to memryboxes
UPDATE memryboxes m
SET published_narration_id = gn.id
FROM gallery_narrations gn
WHERE m.id = gn.memrybox_id
  AND gn.is_published = TRUE
  AND m.published_narration_id IS NULL;
