-- Migration: 004_user_preferences.sql
-- Created: 2025-12-16
-- Description: Add user preferences JSONB column for storing user settings
--
-- This allows storing user preferences like:
-- - hideWelcomeModal: boolean (don't show welcome modal on MemryBox entry)
-- - Future preferences can be added without schema changes

-- Add preferences column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}';

-- Add comment for documentation
COMMENT ON COLUMN users.preferences IS 'User preferences stored as JSON (e.g., hideWelcomeModal)';
