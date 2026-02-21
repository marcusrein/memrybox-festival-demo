-- Migration: 006_notifications.sql
-- Description: Add notifications table for in-app notifications
-- Created: December 2025

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_address VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL, -- 'indexing_complete', 'share_received', etc.
  title VARCHAR(255) NOT NULL,
  message TEXT,
  qr_id VARCHAR(255), -- Related MemryBox if applicable
  object_photo TEXT, -- Thumbnail for visual context
  read_at TIMESTAMPTZ, -- NULL = unread
  dismissed_at TIMESTAMPTZ, -- NULL = not dismissed (still visible)
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for efficient user queries
CREATE INDEX IF NOT EXISTS idx_notifications_user_address
  ON notifications(user_address);

-- Index for unread/undismissed queries
CREATE INDEX IF NOT EXISTS idx_notifications_user_undismissed
  ON notifications(user_address, dismissed_at) WHERE dismissed_at IS NULL;

-- Comment
COMMENT ON TABLE notifications IS 'In-app notifications for users';
