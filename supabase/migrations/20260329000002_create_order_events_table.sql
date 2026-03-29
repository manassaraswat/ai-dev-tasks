-- Migration: Create order_events table for timeline/auditability
-- Ticket: BUI-6
-- Rollback: DROP TABLE IF EXISTS order_events;

CREATE TYPE order_event_type AS ENUM (
  'status_changed',
  'payment_link_created',
  'payment_attempted',
  'payment_paid',
  'payment_failed',
  'refund_initiated',
  'refund_completed',
  'refund_failed',
  'note_added',
  'sent_to_seller',
  'handoff_confirmed'
);

CREATE TABLE order_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid            NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type  order_event_type NOT NULL,
  from_status order_status,
  to_status   order_status,
  metadata    jsonb           DEFAULT '{}',
  actor       text,
  created_at  timestamptz     NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_events_order_id ON order_events (order_id);
CREATE INDEX idx_order_events_created_at ON order_events (order_id, created_at ASC);
CREATE INDEX idx_order_events_type ON order_events (event_type);
