-- Migration 019: Add gift columns to memryboxes
-- These columns support gift messaging feature

ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS gift_from_name VARCHAR(255);
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS gift_message TEXT;

-- Add comment for documentation
COMMENT ON COLUMN memryboxes.gift_from_name IS 'Name of person giving the MemryBox as a gift';
COMMENT ON COLUMN memryboxes.gift_message IS 'Optional gift message from sender';
