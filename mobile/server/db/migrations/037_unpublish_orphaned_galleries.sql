-- Migration 037: Unpublish Galleries that lost their published narration
-- Description: Fix data corruption where gallery_status='published' but the published
--              narration was deleted during re-recording. This happened because
--              deleteNarration() was deleting ALL narrations instead of just drafts.

-- Find and unpublish MemryBoxes that claim to be published but have no published narration
UPDATE memryboxes
SET
  gallery_status = 'unpublished',
  narration_locked = FALSE
WHERE gallery_status = 'published'
  AND id NOT IN (
    SELECT DISTINCT memrybox_id
    FROM gallery_narrations
    WHERE is_published = TRUE
  );

-- Log results
DO $$
DECLARE
  unpublished_count INTEGER;
BEGIN
  GET DIAGNOSTICS unpublished_count = ROW_COUNT;
  RAISE NOTICE 'Migration 037: Unpublished % Galleries with missing published narration', unpublished_count;
END $$;
