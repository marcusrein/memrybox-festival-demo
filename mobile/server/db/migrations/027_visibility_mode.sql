-- Migration 027: Add visibility_mode column to memryboxes table
-- This enables Private/Public/Social mode selection during MemryBox creation

-- Add visibility_mode column with default 'social' for backward compatibility
-- 'social' matches current production behavior where all MemryBoxes can be shared
ALTER TABLE memryboxes
ADD COLUMN IF NOT EXISTS visibility_mode VARCHAR(20)
DEFAULT 'social'
CHECK (visibility_mode IN ('private', 'public', 'social'));

-- Add index for filtering by visibility mode
CREATE INDEX IF NOT EXISTS idx_memryboxes_visibility
ON memryboxes(visibility_mode);

-- Add documentation comment
COMMENT ON COLUMN memryboxes.visibility_mode IS
'Privacy mode: private (invite-only), public (view-only default), social (collaborative default)';
