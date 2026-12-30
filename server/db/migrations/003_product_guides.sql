-- Manogyam India B2C Storefront — Migration 003: Product Guides & Approved Video Metadata
-- Stores structured How-to-Use, Assembly, Care & Maintenance, Safety, FAQs, and allowlisted video URL per product.

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS guide_json JSONB;
