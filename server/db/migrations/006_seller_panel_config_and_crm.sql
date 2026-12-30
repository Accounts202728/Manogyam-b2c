-- Migration 006: Seller panel CRM (store-specific customer blocklist), website/SEO config,
-- marketing config (disconnected/test mode), and first-order 10% signup leads.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS blocked_reason TEXT,
  ADD COLUMN IF NOT EXISTS blocked_by TEXT;

CREATE TABLE IF NOT EXISTS store_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS first_order_subscribers (
  id TEXT PRIMARY KEY,
  contact TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
  promo_code TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'popup',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_blocked_at
  ON users (blocked_at)
  WHERE blocked_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_first_order_subscribers_created
  ON first_order_subscribers (created_at DESC);
