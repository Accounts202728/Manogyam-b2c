-- Manogyam India B2C Private Pilot
-- Migration 004: Canonical Server-Side Checkout Request Fingerprint for Idempotency Keys
-- Safe non-destructive migration: column is nullable so pre-existing keys migrate cleanly.
-- Application logic treats rows with NULL request_hash as non-replayable (409 Conflict)
-- rather than allowing unsafe replay of unverified payloads.

ALTER TABLE idempotency_keys
  ADD COLUMN IF NOT EXISTS request_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user_hash
  ON idempotency_keys(user_id, key, request_hash);
