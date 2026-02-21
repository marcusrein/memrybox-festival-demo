-- Migration: 011_performance_indexes.sql
-- Purpose: Add indexes to optimize slow queries identified in production logs
-- Created: 2025-12-23

-- Optimize the slow memories query (119ms in production logs):
-- SELECT m.* FROM memories m WHERE m.memrybox_id = $1 ORDER BY m.created_at DESC
-- This composite index includes created_at DESC for efficient sorting
CREATE INDEX IF NOT EXISTS idx_memories_memrybox_created
ON memories(memrybox_id, created_at DESC);

-- Optimize shares lookup by memrybox_id and status
-- Used when checking active shares for a MemryBox
CREATE INDEX IF NOT EXISTS idx_shares_memrybox_status
ON shares(memrybox_id, status);
