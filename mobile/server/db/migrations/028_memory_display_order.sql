-- Add display_order column to memories table for slideshow feature
-- This allows Gallery MemryBox owners to arrange memories in custom order

-- Add display_order column to memories table
ALTER TABLE memories
ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT NULL;

-- Create index for efficient sorting
CREATE INDEX IF NOT EXISTS idx_memories_display_order
ON memories(memrybox_id, display_order NULLS LAST, created_at DESC);

-- Add comment for documentation
COMMENT ON COLUMN memories.display_order IS
'Custom display order for slideshow mode. NULL means use default created_at order. Lower numbers appear first (1, 2, 3...).';
