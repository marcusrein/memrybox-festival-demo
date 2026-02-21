-- Migration 036: Fix Gallery narration data corruption
-- Description: Sync narrations with memrybox.gallery_status='published'
--              This fixes cases where publish operation partially succeeded
--              leaving memrybox.gallery_status='published' but narration.is_published=FALSE

-- Find and fix ALL narrations that should be published based on memrybox gallery_status
UPDATE gallery_narrations gn
SET
  is_published = TRUE,
  is_active = TRUE,
  published_at = COALESCE(gn.published_at, NOW()),
  version = COALESCE(gn.version, 1)
FROM memryboxes m
WHERE gn.memrybox_id = m.id
  AND m.gallery_status = 'published'
  AND gn.is_published = FALSE;

-- Log results
DO $$
DECLARE
  fixed_count INTEGER;
BEGIN
  GET DIAGNOSTICS fixed_count = ROW_COUNT;
  RAISE NOTICE 'Migration 036: Fixed % narrations with corrupted published state', fixed_count;
END $$;
