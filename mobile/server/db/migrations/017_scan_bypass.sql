-- Migration: 017_scan_bypass.sql
-- Purpose: Add scan bypass feature for shared recipients
-- Created: 2025-12-29
--
-- This allows owners to grant temporary "access without scanning" to shared recipients
-- when the physical anchor is lost or damaged.

-- Add scan bypass expiry to shares table
-- When set and not expired, recipient can access without scanning
ALTER TABLE shares ADD COLUMN IF NOT EXISTS scan_bypass_until TIMESTAMPTZ;

-- Add failed scan tracking to shares table (per-recipient tracking)
-- Used to detect when a shared recipient is having trouble scanning
ALTER TABLE shares ADD COLUMN IF NOT EXISTS failed_scan_count INTEGER DEFAULT 0;
ALTER TABLE shares ADD COLUMN IF NOT EXISTS last_failed_scan_at TIMESTAMPTZ;
ALTER TABLE shares ADD COLUMN IF NOT EXISTS bypass_notification_sent_at TIMESTAMPTZ;

-- Index for checking active bypasses
CREATE INDEX IF NOT EXISTS idx_shares_bypass_active
ON shares(memrybox_id, shared_with)
WHERE scan_bypass_until IS NOT NULL;

-- Index for finding shares with recent failed scans
CREATE INDEX IF NOT EXISTS idx_shares_failed_scans
ON shares(memrybox_id, failed_scan_count)
WHERE failed_scan_count > 0;

COMMENT ON COLUMN shares.scan_bypass_until IS 'When set, recipient can access without scanning until this time';
COMMENT ON COLUMN shares.failed_scan_count IS 'Number of failed scan attempts by this recipient';
COMMENT ON COLUMN shares.last_failed_scan_at IS 'Timestamp of last failed scan attempt';
COMMENT ON COLUMN shares.bypass_notification_sent_at IS 'When we last notified owner about failed scans (rate limiting)';
