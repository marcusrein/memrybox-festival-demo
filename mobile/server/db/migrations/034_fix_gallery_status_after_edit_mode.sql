-- Migration 034: Fix gallery_status for boxes that entered edit mode before the fix
-- Description: Before the fix, enterGalleryEditMode() changed gallery_status from 'published' to 'draft'
--              This migration restores gallery_status='published' for boxes that have published+active narrations

-- Fix memryboxes that have gallery_status='draft' but actually have a published Gallery
UPDATE memryboxes m
SET gallery_status = 'published'
WHERE m.gallery_status = 'draft'
  AND EXISTS (
    SELECT 1
    FROM gallery_narrations gn
    WHERE gn.memrybox_id = m.id
      AND gn.is_published = TRUE
      AND gn.is_active = TRUE
  );

COMMENT ON TABLE memryboxes IS
'MemryBoxes (physical objects with attached digital memories).
gallery_status: ''none''=no Gallery, ''draft''=creating Gallery, ''published''=Gallery live, ''unpublished''=taken offline.
Note: gallery_status should remain ''published'' even while editing (zero-downtime editing).';
