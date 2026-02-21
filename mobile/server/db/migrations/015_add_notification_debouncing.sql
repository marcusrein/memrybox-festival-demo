-- Add columns for 24-hour email notification debouncing
-- When mode changes, we immediately send in-app notifications but delay emails
-- After 24 hours of no changes, we send ONE email with the final state

ALTER TABLE memryboxes
ADD COLUMN IF NOT EXISTS last_notified_visibility_mode VARCHAR(50),
ADD COLUMN IF NOT EXISTS pending_notification_mode VARCHAR(50),
ADD COLUMN IF NOT EXISTS pending_notification_since TIMESTAMP;

-- Backfill: Set last_notified_visibility_mode to current mode for existing boxes
-- Only run if visibility_mode column exists (created in migration 027)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'memryboxes' AND column_name = 'visibility_mode'
  ) THEN
    UPDATE memryboxes
    SET last_notified_visibility_mode = visibility_mode
    WHERE last_notified_visibility_mode IS NULL;
  END IF;
END $$;

COMMENT ON COLUMN memryboxes.last_notified_visibility_mode IS 'The visibility mode we last sent email notifications about';
COMMENT ON COLUMN memryboxes.pending_notification_mode IS 'The current mode if changed (pending email notification)';
COMMENT ON COLUMN memryboxes.pending_notification_since IS 'When the mode first changed (for 24h debouncing timer)';
