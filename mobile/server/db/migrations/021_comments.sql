-- Photo Comments System
-- Allows multiple text or voice comments per memory (photo)
-- Replaces the single audio_attachment per memory

-- Create comments table
CREATE TABLE IF NOT EXISTS comments (
  id VARCHAR(64) PRIMARY KEY,                    -- 'cmt_{timestamp}_{random}'
  memory_id VARCHAR(64) NOT NULL,                -- References memories(id)
  commenter_id INT NOT NULL,                     -- References users(id)

  -- Comment content (one of these will be populated based on type)
  comment_type VARCHAR(20) NOT NULL,             -- 'text' | 'voice'
  text_content TEXT,                             -- For text comments
  audio_storage_id VARCHAR(255),                 -- For voice comments (R2 key)
  audio_file_name VARCHAR(255),
  audio_file_size INT,
  audio_duration INT,                            -- Duration in seconds

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),

  -- Foreign key constraints
  CONSTRAINT fk_comments_memory FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_user FOREIGN KEY (commenter_id) REFERENCES users(id) ON DELETE CASCADE,

  -- Ensure either text or voice content is provided
  CONSTRAINT valid_comment_content CHECK (
    (comment_type = 'text' AND text_content IS NOT NULL AND text_content != '') OR
    (comment_type = 'voice' AND audio_storage_id IS NOT NULL)
  )
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_comments_memory ON comments(memory_id);
CREATE INDEX IF NOT EXISTS idx_comments_commenter ON comments(commenter_id);
CREATE INDEX IF NOT EXISTS idx_comments_created ON comments(created_at);
CREATE INDEX IF NOT EXISTS idx_comments_audio_storage ON comments(audio_storage_id) WHERE audio_storage_id IS NOT NULL;

-- Migrate existing voice notes (audioAttachment) to comments table
-- This preserves all existing voice notes as the first comment on each photo
-- Only migrate if we can determine a valid commenter_id (NOT NULL constraint)
INSERT INTO comments (id, memory_id, commenter_id, comment_type, audio_storage_id, audio_file_name, audio_file_size, created_at, updated_at)
SELECT
  'cmt_migrated_' || m.id,
  m.id,
  COALESCE(m.uploader_id, (SELECT mb.owner_id FROM memryboxes mb WHERE mb.id = m.memrybox_id LIMIT 1)),
  'voice',
  m.audio_storage_id,
  m.audio_file_name,
  m.audio_file_size,
  COALESCE(m.created_at, NOW()),
  NOW()
FROM memories m
WHERE m.audio_storage_id IS NOT NULL
  AND COALESCE(m.uploader_id, (SELECT mb.owner_id FROM memryboxes mb WHERE mb.id = m.memrybox_id LIMIT 1)) IS NOT NULL
ON CONFLICT (id) DO NOTHING;

-- Note: We keep the audio columns on memories table for now (backward compatibility)
-- They can be removed in a future migration once the comment system is stable
