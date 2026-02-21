-- Migration 026: Normalize Share Emails to Lowercase
-- Purpose: Fix auto-accept for existing invites by normalizing all emails to lowercase
-- Date: 2026-01-09
--
-- Background:
-- Previously, emails were stored as-is in shares and invites tables, causing
-- auto-accept to fail when invite email case didn't match login email case.
-- Example: Invite to "Remy0004@gmail.com" wouldn't match "remy0004@gmail.com" login.
--
-- This migration normalizes all existing emails to lowercase for case-insensitive matching.

-- Normalize emails in shares table (shared_with column)
-- This column contains either email addresses (for pending shares) or userAddress (for accepted shares)
-- We only need to normalize email addresses (those containing '@')
UPDATE shares
SET shared_with = LOWER(shared_with)
WHERE shared_with IS NOT NULL
  AND shared_with LIKE '%@%';

-- Normalize emails in invites table
UPDATE invites
SET email = LOWER(email)
WHERE email IS NOT NULL;

-- Report results
DO $$
DECLARE
  shares_updated INTEGER;
  invites_updated INTEGER;
BEGIN
  -- Count how many rows were affected
  GET DIAGNOSTICS shares_updated = ROW_COUNT;

  SELECT COUNT(*) INTO invites_updated
  FROM invites
  WHERE email IS NOT NULL;

  RAISE NOTICE 'Migration 026 complete:';
  RAISE NOTICE '  - Normalized % email(s) in shares table', shares_updated;
  RAISE NOTICE '  - Normalized % email(s) in invites table', invites_updated;
END $$;
