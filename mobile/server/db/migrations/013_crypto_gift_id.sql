-- Migration: 013_crypto_gift_id.sql
-- Created: 2025-12-23
-- Description: Add gift_id column for smart contract integration

-- Add gift_id column for smart contract (bytes32 hash used as unique identifier)
ALTER TABLE memory_crypto
ADD COLUMN IF NOT EXISTS gift_id VARCHAR(66);

-- Index for looking up by gift_id
CREATE INDEX IF NOT EXISTS idx_memory_crypto_gift_id ON memory_crypto(gift_id);

-- Add comment
COMMENT ON COLUMN memory_crypto.gift_id IS 'bytes32 hash used as unique gift identifier in smart contract';
