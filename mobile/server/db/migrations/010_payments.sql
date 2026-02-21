-- 010_payments.sql
-- Simple payments tracking for Stripe checkout

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  stripe_session_id VARCHAR(255) UNIQUE NOT NULL,
  amount_cents INTEGER NOT NULL,
  status VARCHAR(50) DEFAULT 'completed',
  used_at TIMESTAMPTZ,  -- NULL = unused, timestamp = used for creation
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for checking unused payments by user
CREATE INDEX IF NOT EXISTS idx_payments_user_unused ON payments(user_id, used_at) WHERE used_at IS NULL;
