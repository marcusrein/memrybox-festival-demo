-- Migration: 001_initial_schema.sql
-- Created: 2025-12-15
-- Description: Initial PostgreSQL schema for MemryBox
--
-- This migration creates the core tables needed for MemryBox:
-- - users: User accounts by wallet address
-- - memryboxes: MemryBox containers with object metadata
-- - memories: Individual memories (photos, videos, audio, text)
-- - shares: Sharing permissions between users
-- - invites: Email invite tokens for sharing
-- - unlocks: 24-hour access windows after scanning
-- - object_mappings: Vision API object detection mappings
-- - client_logs: Client-side log ingestion

-- Users table
-- Stores unique wallet addresses that have interacted with the system
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  address VARCHAR(255) UNIQUE NOT NULL,
  email VARCHAR(255),
  display_name VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_address ON users(address);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- MemryBoxes table
-- Main container for memories, linked to physical objects
CREATE TABLE IF NOT EXISTS memryboxes (
  id VARCHAR(100) PRIMARY KEY,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  object_name VARCHAR(255),
  user_object_name VARCHAR(255),
  description TEXT,
  trigger_type VARCHAR(20) DEFAULT 'object',
  object_photo TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  sealed_at TIMESTAMPTZ,
  sealed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  indexing_complete BOOLEAN DEFAULT FALSE,
  last_accessed_at TIMESTAMPTZ,
  memory_count INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_memryboxes_owner ON memryboxes(owner_id);
CREATE INDEX IF NOT EXISTS idx_memryboxes_trigger ON memryboxes(trigger_type);

-- Memories table
-- Individual memories stored in a MemryBox
CREATE TABLE IF NOT EXISTS memories (
  id VARCHAR(100) PRIMARY KEY,
  memrybox_id VARCHAR(100) REFERENCES memryboxes(id) ON DELETE CASCADE,
  uploader_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  storage_id VARCHAR(255),
  blob_id VARCHAR(255),
  file_name VARCHAR(255),
  file_type VARCHAR(50),
  file_size INTEGER,
  name VARCHAR(255),
  thumbnail TEXT,
  content_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  audio_storage_id VARCHAR(255),
  audio_file_name VARCHAR(255),
  audio_file_size INTEGER
);
CREATE INDEX IF NOT EXISTS idx_memories_memrybox ON memories(memrybox_id);
CREATE INDEX IF NOT EXISTS idx_memories_storage ON memories(storage_id);
CREATE INDEX IF NOT EXISTS idx_memories_blob ON memories(blob_id);
CREATE INDEX IF NOT EXISTS idx_memories_uploader ON memories(uploader_id);

-- Shares table
-- Tracks sharing permissions between users for MemryBoxes
CREATE TABLE IF NOT EXISTS shares (
  id VARCHAR(100) PRIMARY KEY,
  memrybox_id VARCHAR(100) REFERENCES memryboxes(id) ON DELETE CASCADE,
  owner_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  shared_with VARCHAR(255) NOT NULL,
  role VARCHAR(20) DEFAULT 'viewer',
  status VARCHAR(20) DEFAULT 'pending',
  gift_from_name VARCHAR(255),
  gift_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  accepted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_shares_memrybox ON shares(memrybox_id);
CREATE INDEX IF NOT EXISTS idx_shares_recipient ON shares(shared_with);
CREATE INDEX IF NOT EXISTS idx_shares_status ON shares(status);
CREATE INDEX IF NOT EXISTS idx_shares_owner ON shares(owner_id);

-- Invites table
-- Email invite tokens for sharing MemryBoxes
CREATE TABLE IF NOT EXISTS invites (
  token VARCHAR(255) PRIMARY KEY,
  share_id VARCHAR(100) REFERENCES shares(id) ON DELETE CASCADE,
  email VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_invites_share ON invites(share_id);
CREATE INDEX IF NOT EXISTS idx_invites_email ON invites(email);
CREATE INDEX IF NOT EXISTS idx_invites_expires ON invites(expires_at);

-- Unlocks table
-- 24-hour access windows after scanning a physical object
CREATE TABLE IF NOT EXISTS unlocks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  memrybox_id VARCHAR(100) REFERENCES memryboxes(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE(user_id, memrybox_id)
);
CREATE INDEX IF NOT EXISTS idx_unlocks_user ON unlocks(user_id);
CREATE INDEX IF NOT EXISTS idx_unlocks_memrybox ON unlocks(memrybox_id);
CREATE INDEX IF NOT EXISTS idx_unlocks_expires ON unlocks(expires_at);

-- Object mappings table
-- Vision API object detection mappings
CREATE TABLE IF NOT EXISTS object_mappings (
  object_id VARCHAR(100) PRIMARY KEY,
  memrybox_id VARCHAR(100) REFERENCES memryboxes(id) ON DELETE CASCADE,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_object_mappings_memrybox ON object_mappings(memrybox_id);

-- Client logs table
-- Ingested logs from mobile clients
CREATE TABLE IF NOT EXISTS client_logs (
  id SERIAL PRIMARY KEY,
  session_id VARCHAR(100),
  user_address VARCHAR(255),
  level VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  context JSONB,
  client_timestamp TIMESTAMPTZ,
  server_timestamp TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_client_logs_session ON client_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_client_logs_user ON client_logs(user_address);
CREATE INDEX IF NOT EXISTS idx_client_logs_level ON client_logs(level);
CREATE INDEX IF NOT EXISTS idx_client_logs_time ON client_logs(server_timestamp);

-- Add comments for documentation
COMMENT ON TABLE users IS 'User accounts identified by wallet address';
COMMENT ON TABLE memryboxes IS 'MemryBox containers linked to physical objects';
COMMENT ON TABLE memories IS 'Individual memories (photos, videos, audio) within a MemryBox';
COMMENT ON TABLE shares IS 'Sharing permissions between users';
COMMENT ON TABLE invites IS 'Email invite tokens for pending shares';
COMMENT ON TABLE unlocks IS '24-hour access windows after object scanning';
COMMENT ON TABLE object_mappings IS 'Vision API object detection mappings';
COMMENT ON TABLE client_logs IS 'Ingested logs from mobile clients';
