-- Migration 032: Gallery Snapshot System
-- Description: Enables immutable published Gallery snapshots with zero-downtime editing
-- When a Gallery is published, we freeze a snapshot of memory data so future edits
-- (delete, reorder, add memories) don't break the published experience.

-- ============================================================================
-- 1. Add snapshot columns to gallery_narrations
-- ============================================================================

-- Add memory snapshot (frozen state at publish time)
ALTER TABLE gallery_narrations
ADD COLUMN memory_snapshot JSONB DEFAULT NULL,
ADD COLUMN is_active BOOLEAN DEFAULT TRUE,
ADD COLUMN version INTEGER DEFAULT 1,
ADD COLUMN replaced_by INTEGER REFERENCES gallery_narrations(id) ON DELETE SET NULL;

-- Index for finding active published narrations
CREATE INDEX idx_gallery_narrations_active
ON gallery_narrations(memrybox_id, is_published, is_active)
WHERE is_published = TRUE AND is_active = TRUE;

COMMENT ON COLUMN gallery_narrations.memory_snapshot IS
'Frozen snapshot of memories at publish time: [{"id": "m1", "order": 1, "thumbnail": "...", "name": "...", "fileType": "image"}, ...]
This ensures published Gallery works even if memories are deleted/reordered.';

COMMENT ON COLUMN gallery_narrations.is_active IS
'Only one published narration can be active per MemryBox. When re-publishing, old version is marked inactive.';

COMMENT ON COLUMN gallery_narrations.version IS
'Version number increments with each publish (v1, v2, v3...). Helps users understand edit history.';

COMMENT ON COLUMN gallery_narrations.replaced_by IS
'Points to the newer version that replaced this one. Used for version history tracking.';


-- ============================================================================
-- 2. Add gallery_status to memryboxes
-- ============================================================================

-- Gallery status enum: none, draft, published, unpublished
ALTER TABLE memryboxes
ADD COLUMN gallery_status VARCHAR(50) DEFAULT 'none';

-- Update status for existing boxes
UPDATE memryboxes m
SET gallery_status =
  CASE
    WHEN EXISTS (
      SELECT 1 FROM gallery_narrations gn
      WHERE gn.memrybox_id = m.id
      AND gn.is_published = TRUE
      AND gn.is_active = TRUE
    ) THEN 'published'
    WHEN EXISTS (
      SELECT 1 FROM gallery_narrations gn
      WHERE gn.memrybox_id = m.id
      AND gn.is_published = FALSE
    ) THEN 'draft'
    ELSE 'none'
  END
WHERE visibility_mode = 'public';

CREATE INDEX idx_memryboxes_gallery_status ON memryboxes(gallery_status);

COMMENT ON COLUMN memryboxes.gallery_status IS
'Gallery lifecycle state:
- "none": No Gallery created yet
- "draft": Gallery being edited (not visible to explorers)
- "published": Gallery is live (explorers see it)
- "unpublished": Gallery taken offline (explorers see nothing)';


-- ============================================================================
-- 3. Migrate existing published Galleries to use snapshots
-- ============================================================================

-- For each published Gallery, create a memory snapshot from current state
-- This preserves existing published Galleries when we deploy this migration
UPDATE gallery_narrations gn
SET memory_snapshot = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', m.id,
      'displayOrder', COALESCE(m.display_order, 0),
      'thumbnail', m.thumbnail,
      'storageId', m.storage_id,
      'displayName', COALESCE(m.name, m.file_name),
      'fileName', m.file_name,
      'fileType', m.file_type,
      'fileSize', m.file_size
    )
    ORDER BY COALESCE(m.display_order, 0), m.created_at
  )
  FROM memories m
  WHERE m.memrybox_id = gn.memrybox_id
)
WHERE gn.is_published = TRUE
  AND gn.memory_snapshot IS NULL;


-- ============================================================================
-- Rollback script (for reference)
-- ============================================================================
-- To rollback this migration, run:
-- ALTER TABLE gallery_narrations
--   DROP COLUMN memory_snapshot,
--   DROP COLUMN is_active,
--   DROP COLUMN version,
--   DROP COLUMN replaced_by;
-- DROP INDEX idx_gallery_narrations_active;
-- ALTER TABLE memryboxes DROP COLUMN gallery_status;
-- DROP INDEX idx_memryboxes_gallery_status;
