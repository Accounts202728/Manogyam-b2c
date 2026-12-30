-- Migration 002: Performance indexes and relational integrity checks

CREATE INDEX IF NOT EXISTS idx_sessions_user_expires
  ON sessions (user_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_addresses_user
  ON customer_addresses (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_brand_category_status
  ON products (brand, category, status);

CREATE INDEX IF NOT EXISTS idx_variants_product
  ON product_variants (product_id);

CREATE INDEX IF NOT EXISTS idx_orders_customer_created
  ON orders (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status_warehouse
  ON orders (status, warehouse);

CREATE INDEX IF NOT EXISTS idx_order_items_order
  ON order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs (created_at DESC);
