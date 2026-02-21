-- Migration: Add scan_failure_reported_at column for tracking when recipients report scan failures
-- This allows owners to know when someone had trouble scanning their object MemryBox

ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS scan_failure_reported_at TIMESTAMP WITH TIME ZONE;

-- Index for efficient queries when loading MemryBox data
CREATE INDEX IF NOT EXISTS idx_memryboxes_scan_failure_reported_at ON memryboxes(scan_failure_reported_at) WHERE scan_failure_reported_at IS NOT NULL;
