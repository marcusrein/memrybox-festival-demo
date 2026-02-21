-- Migration 038: Add forgotten status for hiding MemryBoxes in Explore mode
-- Description: Allow users to hide MemryBoxes from their Explore view without deleting them.
--              Forgotten boxes can be restored anytime from the "Forgotten MemryBoxes" section.

-- Add is_forgotten column to memryboxes table
ALTER TABLE memryboxes
ADD COLUMN IF NOT EXISTS is_forgotten BOOLEAN DEFAULT FALSE;

-- Create index for faster filtering of forgotten boxes
CREATE INDEX IF NOT EXISTS idx_memryboxes_forgotten
ON memryboxes(owner_id, is_forgotten)
WHERE is_forgotten = TRUE;

-- Log migration completion
DO $$
BEGIN
  RAISE NOTICE 'Migration 038: Added is_forgotten column to memryboxes table';
END $$;
