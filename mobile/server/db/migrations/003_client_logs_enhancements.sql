-- Migration: 003_client_logs_enhancements.sql
-- Description: Enhance client_logs table for production debugging
-- Created: December 2025

-- Add device info column for debugging device-specific issues
ALTER TABLE client_logs ADD COLUMN IF NOT EXISTS device_info JSONB;

-- Add stack trace column for error logs
ALTER TABLE client_logs ADD COLUMN IF NOT EXISTS stack TEXT;

-- Add index for efficient cleanup queries (old logs)
-- Note: Using regular index since partial index with NOW() is not allowed (non-immutable)
-- The cleanup query will filter by timestamp at query time instead
CREATE INDEX IF NOT EXISTS idx_client_logs_cleanup
  ON client_logs(server_timestamp);

-- Add composite index for common query patterns (session + level filtering)
CREATE INDEX IF NOT EXISTS idx_client_logs_session_level
  ON client_logs(session_id, level);

-- Update table comment
COMMENT ON TABLE client_logs IS 'Client-side logs with 30-day retention, persisted to DB for production debugging';
