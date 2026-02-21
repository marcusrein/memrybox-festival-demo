-- Migration: 014_additional_indexes.sql
-- Purpose: Add indexes identified in production audit (Dec 2025)
-- Created: 2025-12-26

-- Optimize unlock lookups (used on every access check for non-owners)
-- Query pattern: SELECT ... FROM unlocks u JOIN users WHERE expires_at > NOW()
CREATE INDEX IF NOT EXISTS idx_unlocks_user_expires
ON unlocks(user_id, expires_at);

-- Optimize pending indexing queries (background job runs every 5 min)
-- Query pattern: WHERE trigger_type = 'object' AND indexing_complete = false
CREATE INDEX IF NOT EXISTS idx_memryboxes_pending
ON memryboxes(indexing_complete, trigger_type, created_at DESC)
WHERE indexing_complete = false;

-- Optimize share lookups by recipient (shared-with-me queries)
-- Query pattern: WHERE shared_with = $1 AND status = 'accepted'
CREATE INDEX IF NOT EXISTS idx_shares_user_status
ON shares(shared_with, status);

-- Optimize active notifications lookup
-- Query pattern: WHERE user_address = $1 AND dismissed_at IS NULL
CREATE INDEX IF NOT EXISTS idx_notifications_user_active
ON notifications(user_address)
WHERE dismissed_at IS NULL;

-- Optimize memrybox lookups by owner (common in /api/mobile/user-data)
-- Query pattern: WHERE owner_id = $1
CREATE INDEX IF NOT EXISTS idx_memryboxes_owner
ON memryboxes(owner_id);
