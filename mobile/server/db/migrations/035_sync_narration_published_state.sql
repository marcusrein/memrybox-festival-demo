-- Migration 035: Sync narration published state with gallery_status
-- Description: Fix data corruption where memrybox.gallery_status='published'
--              but gallery_narrations.is_published=FALSE
--              This happens when publish operation partially succeeds or gets interrupted

-- Find and fix narrations that should be published based on memrybox gallery_status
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
  RAISE NOTICE 'Fixed % narrations to match published gallery_status', fixed_count;
END $$;

COMMENT ON TABLE gallery_narrations IS
'Stores audio narration files and navigation timelines for Gallery MemryBoxes.
is_published: marks if narration has been published (made live)
is_active: marks the current active version (old versions set to FALSE when new version published)
gallery_status on memryboxes must match: if gallery_status=''published'', at least one narration must have is_published=TRUE AND is_active=TRUE';
