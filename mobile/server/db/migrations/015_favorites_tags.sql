-- Migration: 015_favorites_tags.sql
-- Created: 2025-12-27
-- Description: Add favorites and emoji tags to MemryBoxes for organization
--
-- Features:
-- - is_favorited: Boolean to mark favorite MemryBoxes (starred)
-- - tags: JSONB array of emoji tags [{emoji: "🎁", label: "gift"}, ...]

-- Add is_favorited column to memryboxes
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS is_favorited BOOLEAN DEFAULT false;

-- Add tags column as JSONB array (stores emoji + label pairs)
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]';

-- Index for filtering by favorites
CREATE INDEX IF NOT EXISTS idx_memryboxes_favorited ON memryboxes(is_favorited) WHERE is_favorited = true;

-- GIN index for efficient JSONB tag queries
CREATE INDEX IF NOT EXISTS idx_memryboxes_tags ON memryboxes USING GIN(tags);

-- Comments
COMMENT ON COLUMN memryboxes.is_favorited IS 'Whether this MemryBox is starred/favorited by owner';
COMMENT ON COLUMN memryboxes.tags IS 'Array of emoji tags: [{emoji: "🎁", label: "gift"}, ...]';
