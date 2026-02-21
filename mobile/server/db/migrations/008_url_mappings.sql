-- Migration: 008_url_mappings.sql
-- Description: Add url_mappings table for short URL persistence
-- Created: December 2025

-- URL Mappings table for short links
CREATE TABLE IF NOT EXISTS url_mappings (
  short_id VARCHAR(20) PRIMARY KEY,
  target_url TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for efficient lookups (short_id is already primary key, so indexed)

-- Comment
COMMENT ON TABLE url_mappings IS 'Persistent storage for short URL mappings';
