-- Migration: 005_indexing_email_sent.sql
-- Created: 2025-12-16
-- Description: Track when "MemryBox ready" indexing completion email was sent
--
-- This prevents duplicate emails on server restarts by storing the timestamp
-- in the database instead of a local file.

-- Add column to track when indexing complete email was sent
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS indexing_email_sent_at TIMESTAMPTZ;

-- Add comment for documentation
COMMENT ON COLUMN memryboxes.indexing_email_sent_at IS 'Timestamp when indexing completion email was sent (null = not sent)';
