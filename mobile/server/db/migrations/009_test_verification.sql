-- Migration 009: Add test verification tracking
-- Purpose: Track when owner successfully verified their MemryBox works via test scan
-- This is required before sharing object-triggered MemryBoxes

-- Add test_verified_at column to memryboxes table
ALTER TABLE memryboxes
ADD COLUMN IF NOT EXISTS test_verified_at TIMESTAMPTZ DEFAULT NULL;

-- Add comment for documentation
COMMENT ON COLUMN memryboxes.test_verified_at IS 'Timestamp when owner verified detection works via test scan. Required before sharing object-triggered MemryBoxes.';
