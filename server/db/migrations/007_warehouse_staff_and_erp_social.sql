-- Migration 007: Location-scoped warehouse staff access and supporting constraints.
-- ERP mapping and social channel settings reuse store_settings (key/value JSONB).

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('customer', 'admin', 'warehouse_staff'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS assigned_locations JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS staff_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE sessions
  DROP CONSTRAINT IF EXISTS sessions_role_check;

ALTER TABLE sessions
  ADD CONSTRAINT sessions_role_check
  CHECK (role IN ('customer', 'admin', 'warehouse_staff'));

CREATE INDEX IF NOT EXISTS idx_users_warehouse_staff
  ON users (role)
  WHERE role = 'warehouse_staff';
