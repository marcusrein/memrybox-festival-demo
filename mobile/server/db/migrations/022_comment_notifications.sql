-- Migration: Comment notification preferences and tracking
-- Adds fields for daily comment digest emails

-- Add notification preferences and tracking to users table
ALTER TABLE users
ADD COLUMN IF NOT EXISTS comment_notifications_enabled BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS last_comment_digest_at TIMESTAMPTZ DEFAULT NOW();

-- Index for efficiently finding users who need digests
CREATE INDEX IF NOT EXISTS idx_users_comment_notifications
ON users(comment_notifications_enabled)
WHERE comment_notifications_enabled = TRUE;

-- Add index on comments for efficient digest queries (comments since last digest)
CREATE INDEX IF NOT EXISTS idx_comments_created_at ON comments(created_at);

-- Composite index for finding comments on a user's memories
CREATE INDEX IF NOT EXISTS idx_comments_memory_created
ON comments(memory_id, created_at DESC);
