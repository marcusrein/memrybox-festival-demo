-- Migration: 008_multi_recipient_sharing.sql
-- Created: 2025-12-31
-- Description: Enable multi-recipient sharing by removing single-viewer constraint
--
-- This migration removes:
-- - idx_shares_single_viewer: The unique partial index that enforced one viewer per MemryBox
--
-- Retained constraints:
-- - idx_shares_unique_active_recipient: Prevents duplicate shares (same memrybox + same email)
--   This ensures you can't share to the same person twice, but allows multiple different people

-- Drop the single-viewer constraint to allow multiple recipients per MemryBox
DROP INDEX IF EXISTS idx_shares_single_viewer;
