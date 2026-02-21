-- Migration: 007_shares_unique_constraint.sql
-- Created: 2025-12-17
-- Description: Add unique constraint to prevent duplicate shares
--
-- This migration adds:
-- 1. Unique partial index on (memrybox_id, shared_with) for non-revoked shares
--    Prevents duplicate shares to the same email for the same MemryBox
--
-- 2. Unique partial index on (memrybox_id) for viewer role non-revoked shares
--    Enforces single recipient policy for gift MemryBoxes

-- Prevent duplicate shares (same memrybox + same email)
-- Only applies to active shares (not revoked)
CREATE UNIQUE INDEX IF NOT EXISTS idx_shares_unique_active_recipient
ON shares(memrybox_id, shared_with)
WHERE status NOT IN ('revoked', 'declined', 'left');

-- Enforce single viewer per MemryBox (gift recipient policy)
-- Only one non-revoked viewer allowed per MemryBox
CREATE UNIQUE INDEX IF NOT EXISTS idx_shares_single_viewer
ON shares(memrybox_id)
WHERE role = 'viewer' AND status NOT IN ('revoked', 'declined', 'left');
