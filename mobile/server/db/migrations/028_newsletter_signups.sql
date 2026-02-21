-- Migration 028: Newsletter signups table
-- Simple table to capture email signups from InfoScreen

CREATE TABLE IF NOT EXISTS newsletter_signups (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  user_agent TEXT,
  ip_address VARCHAR(45)
);

-- Index for quick email lookups (prevent duplicates)
CREATE INDEX IF NOT EXISTS idx_newsletter_email ON newsletter_signups(email);
