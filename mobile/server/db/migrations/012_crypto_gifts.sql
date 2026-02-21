-- Migration: 012_crypto_gifts.sql
-- Created: 2025-12-23
-- Description: Add crypto gift support to MemryBox
--
-- This migration adds:
-- - memory_crypto: Tracks ETH gifts attached to memories
-- - Supports escrow pattern with platform fee collection

-- Crypto gift table
-- Tracks ETH deposits/claims attached to memories
CREATE TABLE IF NOT EXISTS memory_crypto (
  id SERIAL PRIMARY KEY,
  memory_id VARCHAR(100) REFERENCES memories(id) ON DELETE CASCADE,
  memrybox_id VARCHAR(100) REFERENCES memryboxes(id) ON DELETE CASCADE,

  -- Transaction details
  deposit_tx_hash VARCHAR(66),              -- Deposit transaction hash
  claim_tx_hash VARCHAR(66),                -- Claim transaction hash (when claimed)
  refund_tx_hash VARCHAR(66),               -- Refund transaction hash (if expired)

  -- Amounts (stored as string to handle BigInt precision)
  amount_wei VARCHAR(78) NOT NULL,          -- Gift amount in wei
  fee_wei VARCHAR(78) NOT NULL,             -- Platform fee collected in wei
  total_wei VARCHAR(78) NOT NULL,           -- Total deposited (amount + fee)

  -- Addresses
  sender_address VARCHAR(42) NOT NULL,      -- Who sent the gift
  recipient_address VARCHAR(42),            -- Who received (set on claim)

  -- Status tracking
  status VARCHAR(20) DEFAULT 'pending',     -- pending, deposited, claimed, refunded, expired

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  deposited_at TIMESTAMPTZ,                 -- When deposit confirmed on-chain
  claimed_at TIMESTAMPTZ,                   -- When recipient claimed
  refunded_at TIMESTAMPTZ,                  -- When refunded (if expired)
  expires_at TIMESTAMPTZ,                   -- When gift expires (90 days from deposit)

  -- Network info
  chain_id INTEGER DEFAULT 84532,           -- Base Sepolia by default
  network VARCHAR(50) DEFAULT 'base-sepolia'
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_memory_crypto_memory ON memory_crypto(memory_id);
CREATE INDEX IF NOT EXISTS idx_memory_crypto_memrybox ON memory_crypto(memrybox_id);
CREATE INDEX IF NOT EXISTS idx_memory_crypto_status ON memory_crypto(status);
CREATE INDEX IF NOT EXISTS idx_memory_crypto_sender ON memory_crypto(sender_address);
CREATE INDEX IF NOT EXISTS idx_memory_crypto_expires ON memory_crypto(expires_at);

-- Add crypto file type to memories if not exists
-- This allows crypto to appear alongside photos, videos, etc.
DO $$
BEGIN
  -- Ensure file_type can accommodate 'crypto' type
  -- (varchar is flexible, but documenting the new valid value)
  COMMENT ON COLUMN memories.file_type IS
    'Type of memory content: image, video, audio, text, crypto';
END $$;

-- Platform wallet balance tracking (optional, for analytics)
CREATE TABLE IF NOT EXISTS platform_crypto_stats (
  id SERIAL PRIMARY KEY,
  date DATE DEFAULT CURRENT_DATE,
  total_deposits_wei VARCHAR(78) DEFAULT '0',
  total_fees_wei VARCHAR(78) DEFAULT '0',
  total_claims_wei VARCHAR(78) DEFAULT '0',
  total_refunds_wei VARCHAR(78) DEFAULT '0',
  deposit_count INTEGER DEFAULT 0,
  claim_count INTEGER DEFAULT 0,
  refund_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_crypto_stats_date ON platform_crypto_stats(date);
