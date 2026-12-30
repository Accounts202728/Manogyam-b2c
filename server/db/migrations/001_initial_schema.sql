-- Migration 001: Initial Manogyam India B2C Schema (PostgreSQL 14+)
-- Retail units are strictly piece or set (never B2B cartons).

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin')),
  default_pin VARCHAR(6) NOT NULL DEFAULT '201301',
  city TEXT NOT NULL DEFAULT 'Noida',
  state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  line1 TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code VARCHAR(6) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  brand TEXT NOT NULL CHECK (brand IN ('Manogyam', 'Quick Fit')),
  category TEXT NOT NULL CHECK (category IN ('Fitness Accessories', 'Sports Goods', 'Home & Kitchen')),
  unit_type TEXT NOT NULL CHECK (unit_type IN ('piece', 'set')),
  short_description TEXT NOT NULL,
  description TEXT NOT NULL,
  image TEXT,
  artwork_kind TEXT,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.80,
  review_count INTEGER NOT NULL DEFAULT 0,
  hsn_code VARCHAR(16) NOT NULL,
  warranty TEXT NOT NULL,
  highlights_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  specs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  attribute TEXT NOT NULL,
  unit_type TEXT NOT NULL CHECK (unit_type IN ('piece', 'set')),
  color_hex VARCHAR(16),
  mrp INTEGER NOT NULL CHECK (mrp > 0),
  selling_price INTEGER NOT NULL CHECK (selling_price > 0 AND selling_price <= mrp),
  gst_rate INTEGER NOT NULL CHECK (gst_rate IN (12, 18)),
  weight_kg NUMERIC(6,2) NOT NULL DEFAULT 1.00,
  noida_stock INTEGER NOT NULL DEFAULT 0 CHECK (noida_stock >= 0),
  bangalore_stock INTEGER NOT NULL DEFAULT 0 CHECK (bangalore_stock >= 0),
  reserved_noida INTEGER NOT NULL DEFAULT 0 CHECK (reserved_noida >= 0),
  reserved_bangalore INTEGER NOT NULL DEFAULT 0 CHECK (reserved_bangalore >= 0),
  reorder_threshold INTEGER NOT NULL DEFAULT 10 CHECK (reorder_threshold >= 0)
);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, variant_id)
);

CREATE TABLE IF NOT EXISTS wishlists (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS promotions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('percent', 'flat')),
  value INTEGER NOT NULL CHECK (value > 0),
  min_order_value INTEGER NOT NULL DEFAULT 0 CHECK (min_order_value >= 0),
  max_discount INTEGER,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at DATE NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  customer_snapshot_json JSONB NOT NULL,
  warehouse TEXT NOT NULL CHECK (warehouse IN ('noida', 'bangalore')),
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'Confirmed', 'Packed', 'Dispatched', 'Delivered',
    'Return Requested', 'Return Approved', 'Refunded', 'Cancelled'
  )),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  promo_code_snapshot TEXT,
  promo_discount_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (promo_discount_snapshot >= 0),
  shipping_fee INTEGER NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  gst_included NUMERIC(10,2) NOT NULL DEFAULT 0,
  grand_total INTEGER NOT NULL CHECK (grand_total >= 0),
  tracking_number TEXT NOT NULL,
  tracking_status TEXT NOT NULL DEFAULT 'Order Confirmed — Hub Allocation Complete (Mock)',
  stock_deducted_at TIMESTAMPTZ,
  stock_restored_at TIMESTAMPTZ,
  return_request_json JSONB
);

CREATE TABLE IF NOT EXISTS order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  variant_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_label TEXT NOT NULL,
  brand TEXT NOT NULL,
  unit_type TEXT NOT NULL CHECK (unit_type IN ('piece', 'set')),
  hsn_code VARCHAR(16) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  mrp_snapshot INTEGER NOT NULL,
  unit_price_snapshot INTEGER NOT NULL,
  gst_rate_snapshot INTEGER NOT NULL CHECK (gst_rate_snapshot IN (12, 18)),
  image TEXT,
  artwork_kind TEXT
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (key, user_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
