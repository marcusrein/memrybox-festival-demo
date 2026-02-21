-- 023_welcome_message.sql
-- Add welcome audio message feature for MemryBox creators
-- Allows owners to record a 30-second audio greeting that plays for recipients

-- Add welcome audio columns to memryboxes table (separate statements for safety)
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS welcome_audio_storage_id TEXT;
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS welcome_audio_file_name VARCHAR(255);
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS welcome_audio_file_size INTEGER;
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS welcome_audio_duration INTEGER;
ALTER TABLE memryboxes ADD COLUMN IF NOT EXISTS welcome_audio_created_at TIMESTAMPTZ;

-- Index for quick lookup of MemryBoxes with welcome messages
CREATE INDEX IF NOT EXISTS idx_memryboxes_welcome_audio
ON memryboxes(id) WHERE welcome_audio_storage_id IS NOT NULL;
