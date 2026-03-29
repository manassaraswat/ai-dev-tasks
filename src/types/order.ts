/**
 * Core domain types for the prescription order workflow.
 * These mirror the Supabase schema and serve as the single source of truth
 * for the order lifecycle across services, API routes, and UI.
 */

// ─── Order Status ────────────────────────────────────────────────────

export const ORDER_STATUSES = [
  "uploaded",
  "under_review",
  "approved",
  "rejected",
  "quoted",
  "paid",
  "fulfilled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Valid status transitions. Each key maps to the set of statuses it can
 * transition to. The state machine is enforced at the service layer.
 */
export const VALID_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  uploaded: ["under_review"],
  under_review: ["approved", "rejected"],
  approved: ["quoted"],
  rejected: ["under_review"],
  quoted: ["paid"],
  paid: ["fulfilled"],
  fulfilled: [],
} as const;

// ─── Payment Status ──────────────────────────────────────────────────

export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
  "partially_refunded",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

// ─── Order Event Types ───────────────────────────────────────────────

export const ORDER_EVENT_TYPES = [
  "status_changed",
  "payment_link_created",
  "payment_attempted",
  "payment_paid",
  "payment_failed",
  "refund_initiated",
  "refund_completed",
  "refund_failed",
  "note_added",
  "sent_to_seller",
  "handoff_confirmed",
] as const;

export type OrderEventType = (typeof ORDER_EVENT_TYPES)[number];

// ─── Order ───────────────────────────────────────────────────────────

export interface Order {
  id: string;
  user_id: string | null;
  prescription_url: string;
  status: OrderStatus;
  price: number | null;
  payment_status: PaymentStatus;
  payment_link: string | null;
  razorpay_payment_link_id: string | null;
  notes: string | null;
  refund_amount: number | null;
  refund_reason: string | null;
  refund_id: string | null;
  refunded_at: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Order Event (Timeline Entry) ────────────────────────────────────

export interface OrderEvent {
  id: string;
  order_id: string;
  event_type: OrderEventType;
  from_status: OrderStatus | null;
  to_status: OrderStatus | null;
  metadata: Record<string, unknown>;
  actor: string | null;
  created_at: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────

export function isValidStatusTransition(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return VALID_STATUS_TRANSITIONS[from].includes(to);
}

export function isTerminalStatus(status: OrderStatus): boolean {
  return VALID_STATUS_TRANSITIONS[status].length === 0;
}

export function isRefundableStatus(status: OrderStatus): boolean {
  return status === "fulfilled";
}

export function isPaymentEligibleStatus(status: OrderStatus): boolean {
  return status === "quoted";
}
