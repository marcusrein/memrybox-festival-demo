-- Migration: Normalize user addresses and emails to lowercase
-- This prevents case-sensitivity issues with user lookups
-- Run: node server/db/migrate.cjs

-- Normalize user addresses to lowercase
UPDATE users
SET address = LOWER(address)
WHERE address != LOWER(address);

-- Normalize user emails to lowercase
UPDATE users
SET email = LOWER(email)
WHERE email IS NOT NULL AND email != LOWER(email);

-- Normalize share recipients to lowercase
UPDATE shares
SET shared_with = LOWER(shared_with)
WHERE shared_with IS NOT NULL AND shared_with != LOWER(shared_with);

-- Normalize invite emails to lowercase
UPDATE invites
SET email = LOWER(email)
WHERE email IS NOT NULL AND email != LOWER(email);

-- Log what was done
DO $$
BEGIN
  RAISE NOTICE 'Normalized addresses and emails to lowercase';
END $$;
