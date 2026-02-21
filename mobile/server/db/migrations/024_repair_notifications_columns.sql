-- 024_repair_notifications_columns.sql
-- Repair migration: Add missing columns to notifications table
-- Root cause: CREATE TABLE IF NOT EXISTS doesn't add columns to existing tables
-- This migration safely adds any missing columns

-- Add qr_id if missing (was in original 006 migration but may not exist)
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS qr_id VARCHAR(255);

-- Add object_photo if missing
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS object_photo TEXT;

-- Add read_at if missing
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

-- Add dismissed_at if missing
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dismissed_at TIMESTAMPTZ;

-- Recreate indexes (safe with IF NOT EXISTS)
CREATE INDEX IF NOT EXISTS idx_notifications_user_address
  ON notifications(user_address);

CREATE INDEX IF NOT EXISTS idx_notifications_user_undismissed
  ON notifications(user_address, dismissed_at) WHERE dismissed_at IS NULL;
