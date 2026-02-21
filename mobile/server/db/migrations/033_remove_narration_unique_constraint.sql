-- Migration 033: Remove UNIQUE constraint on gallery_narrations.memrybox_id
-- Description: Migration 030 added UNIQUE(memrybox_id) for one narration per box,
--              but migration 032 introduced versioning which requires multiple narrations
--              per box (draft + published versions). This migration removes the old constraint.

-- Drop the UNIQUE constraint that prevents multiple narrations per memrybox
ALTER TABLE gallery_narrations
DROP CONSTRAINT IF EXISTS gallery_narrations_memrybox_id_key;

-- Note: We keep the regular index for fast lookups (idx_gallery_narrations_memrybox)
-- Note: We rely on is_published and is_active flags to enforce business logic:
--       - Only one published+active narration per memrybox (enforced in application)
--       - Only one unpublished draft per memrybox (enforced in application)

COMMENT ON TABLE gallery_narrations IS
'Stores audio narration files and navigation timelines for Gallery MemryBoxes.
Supports versioning: multiple narrations per box (one published + optional draft).';
