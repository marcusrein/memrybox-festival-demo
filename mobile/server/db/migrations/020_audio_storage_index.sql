-- Add index on audio_storage_id for faster audio attachment downloads
-- This column is queried in getMemoryByStorageId for download permission checks

CREATE INDEX IF NOT EXISTS idx_memories_audio_storage
ON memories(audio_storage_id)
WHERE audio_storage_id IS NOT NULL;
