-- Migration: Create orders table
-- Ticket: BUI-6
-- Rollback: DROP TABLE IF EXISTS orders;

CREATE TYPE order_status AS ENUM (
  'uploaded',
  'under_review',
  'approved',
  'rejected',
  'quoted',
  'paid',
  'fulfilled'
);

CREATE TYPE payment_status AS ENUM (
  'pending',
  'paid',
  'failed',
  'refunded',
  'partially_refunded'
);

CREATE TABLE orders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid,
  prescription_url text NOT NULL,
  status        order_status    NOT NULL DEFAULT 'uploaded',
  price         numeric(10, 2) CHECK (price IS NULL OR price > 0),
  payment_status payment_status NOT NULL DEFAULT 'pending',
  payment_link  text,
  razorpay_payment_link_id text,
  notes         text,
  created_at    timestamptz     NOT NULL DEFAULT now(),
  updated_at    timestamptz     NOT NULL DEFAULT now()
);

CREATE INDEX idx_orders_user_id ON orders (user_id);
CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_payment_status ON orders (payment_status);
CREATE INDEX idx_orders_created_at ON orders (created_at DESC);

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
