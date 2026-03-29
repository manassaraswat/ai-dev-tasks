-- Migration: Add refund-related fields to orders table
-- Ticket: BUI-6
-- Rollback:
--   ALTER TABLE orders DROP COLUMN IF EXISTS refund_amount;
--   ALTER TABLE orders DROP COLUMN IF EXISTS refund_reason;
--   ALTER TABLE orders DROP COLUMN IF EXISTS refund_id;
--   ALTER TABLE orders DROP COLUMN IF EXISTS refunded_at;

ALTER TABLE orders ADD COLUMN refund_amount  numeric(10, 2) CHECK (refund_amount IS NULL OR refund_amount > 0);
ALTER TABLE orders ADD COLUMN refund_reason  text;
ALTER TABLE orders ADD COLUMN refund_id      text;
ALTER TABLE orders ADD COLUMN refunded_at    timestamptz;
