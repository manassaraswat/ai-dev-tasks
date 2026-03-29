import type {
  OrderEventType,
  OrderStatus,
  OrderEvent,
} from "@/types/order";

/**
 * Payload shapes for each event type. Used by services to build
 * timeline entries with consistent, typed metadata.
 */

export interface StatusChangedMeta {
  reason?: string;
}

export interface PaymentLinkCreatedMeta {
  payment_link: string;
  razorpay_payment_link_id: string;
}

export interface PaymentAttemptedMeta {
  razorpay_payment_id?: string;
}

export interface PaymentPaidMeta {
  razorpay_payment_id: string;
  amount: number;
  method?: string;
}

export interface PaymentFailedMeta {
  razorpay_payment_id?: string;
  error_code?: string;
  error_description?: string;
}

export interface RefundInitiatedMeta {
  amount: number;
  reason: string;
}

export interface RefundCompletedMeta {
  refund_id: string;
  amount: number;
}

export interface RefundFailedMeta {
  error_code?: string;
  error_description?: string;
  amount: number;
}

export interface NoteAddedMeta {
  note: string;
}

export interface HandoffMeta {
  pharmacy_name?: string;
  reference_id?: string;
}

export type EventMetadataMap = {
  status_changed: StatusChangedMeta;
  payment_link_created: PaymentLinkCreatedMeta;
  payment_attempted: PaymentAttemptedMeta;
  payment_paid: PaymentPaidMeta;
  payment_failed: PaymentFailedMeta;
  refund_initiated: RefundInitiatedMeta;
  refund_completed: RefundCompletedMeta;
  refund_failed: RefundFailedMeta;
  note_added: NoteAddedMeta;
  sent_to_seller: HandoffMeta;
  handoff_confirmed: HandoffMeta;
};

export interface CreateOrderEventInput<T extends OrderEventType = OrderEventType> {
  order_id: string;
  event_type: T;
  from_status?: OrderStatus | null;
  to_status?: OrderStatus | null;
  metadata?: T extends keyof EventMetadataMap ? EventMetadataMap[T] : Record<string, unknown>;
  actor?: string | null;
}

export function buildOrderEvent<T extends OrderEventType>(
  input: CreateOrderEventInput<T>,
): Omit<OrderEvent, "id" | "created_at"> {
  return {
    order_id: input.order_id,
    event_type: input.event_type,
    from_status: input.from_status ?? null,
    to_status: input.to_status ?? null,
    metadata: (input.metadata ?? {}) as Record<string, unknown>,
    actor: input.actor ?? null,
  };
}
