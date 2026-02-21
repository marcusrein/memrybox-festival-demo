-- Migration: 016_user_specific_tags.sql
-- Created: 2025-12-27
-- Description: Move tags to per-user storage so each user can organize MemryBoxes personally
--
-- Problem: Tags were stored on memryboxes table, making them owner-only
-- Solution: New table where each user can have their own tags for any MemryBox they can access
--
-- This allows:
-- - Owners to tag their own MemryBoxes
-- - Recipients to tag MemryBoxes shared with them
-- - Each user's tags are private to them

-- Create user_memrybox_tags table
CREATE TABLE IF NOT EXISTS user_memrybox_tags (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    qr_id VARCHAR(255) NOT NULL,
    tags JSONB DEFAULT '[]',
    is_favorited BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, qr_id)
);

-- Index for quick lookups by user
CREATE INDEX IF NOT EXISTS idx_user_memrybox_tags_user ON user_memrybox_tags(user_id);

-- Index for quick lookups by qr_id
CREATE INDEX IF NOT EXISTS idx_user_memrybox_tags_qr ON user_memrybox_tags(qr_id);

-- GIN index for efficient tag queries
CREATE INDEX IF NOT EXISTS idx_user_memrybox_tags_tags ON user_memrybox_tags USING GIN(tags);

-- Index for favorites filtering
CREATE INDEX IF NOT EXISTS idx_user_memrybox_tags_favorited ON user_memrybox_tags(user_id, is_favorited) WHERE is_favorited = true;

-- Migrate existing tags from memryboxes to user_memrybox_tags (for owners)
-- This preserves any tags owners have already created
INSERT INTO user_memrybox_tags (user_id, qr_id, tags, is_favorited, created_at, updated_at)
SELECT
    m.owner_id,
    m.id,
    COALESCE(m.tags, '[]'::jsonb),
    COALESCE(m.is_favorited, false),
    NOW(),
    NOW()
FROM memryboxes m
WHERE m.owner_id IS NOT NULL
  AND (m.tags IS NOT NULL AND m.tags != '[]'::jsonb OR m.is_favorited = true)
ON CONFLICT (user_id, qr_id) DO NOTHING;

-- Comments
COMMENT ON TABLE user_memrybox_tags IS 'Per-user tags and favorites for MemryBoxes - allows personal organization';
COMMENT ON COLUMN user_memrybox_tags.user_id IS 'The user who created these tags';
COMMENT ON COLUMN user_memrybox_tags.qr_id IS 'The MemryBox being tagged';
COMMENT ON COLUMN user_memrybox_tags.tags IS 'Array of emoji tags: [{emoji: "🎁", label: "gift"}, ...]';
COMMENT ON COLUMN user_memrybox_tags.is_favorited IS 'Whether this user has favorited/starred this MemryBox';
