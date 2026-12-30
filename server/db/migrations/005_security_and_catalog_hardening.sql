-- Manogyam India B2C Private Pilot
-- Migration 005: Release Security (Session Versioning, Durable Auth Rate Limits)
--                & Staged Catalogue Import + Versioned Stock Adjustments

-- 1. Session versioning on users and sessions for transactional revocation
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_sessions_user_version
  ON sessions(user_id, session_version);

-- 2. Optimistic stock versioning on variants (protects live hub stock from concurrent overwrites)
ALTER TABLE product_variants
  ADD COLUMN IF NOT EXISTS stock_version INTEGER NOT NULL DEFAULT 1;

-- 3. Allow omitting unknown weight, warranty, and rating on staged draft imports (never invent values)
ALTER TABLE products
  ALTER COLUMN rating DROP NOT NULL;

ALTER TABLE products
  ALTER COLUMN rating DROP DEFAULT;

ALTER TABLE products
  ALTER COLUMN warranty DROP NOT NULL;

ALTER TABLE product_variants
  ALTER COLUMN weight_kg DROP NOT NULL;

ALTER TABLE product_variants
  ALTER COLUMN weight_kg DROP DEFAULT;

-- 4. Durable bounded auth rate-limit buckets (per normalized account + trusted source IP)
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_updated_at
  ON auth_rate_limits(updated_at);
