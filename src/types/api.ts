import type {
  Order,
  OrderEvent,
  OrderStatus,
  PaymentStatus,
} from "./order";

// ─── Common ──────────────────────────────────────────────────────────

export interface ApiError {
  error: string;
  details?: string;
}

export interface ApiSuccess<T> {
  data: T;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ─── Upload ──────────────────────────────────────────────────────────

export interface UploadResponse {
  prescription_url: string;
}

// ─── Orders ──────────────────────────────────────────────────────────

export interface CreateOrderRequest {
  prescription_url: string;
  user_id?: string;
  notes?: string;
}

export interface CreateOrderResponse {
  order: Order;
}

export interface GetOrderResponse {
  order: Order;
  events: OrderEvent[];
}

export interface UpdateOrderRequest {
  status?: OrderStatus;
  price?: number;
  payment_status?: PaymentStatus;
  notes?: string;
}

export interface UpdateOrderResponse {
  order: Order;
  event?: OrderEvent;
}

// ─── Payment ─────────────────────────────────────────────────────────

export interface CreatePaymentLinkResponse {
  payment_link: string;
  razorpay_payment_link_id: string;
}

export interface RazorpayWebhookPayload {
  event: string;
  payload: {
    payment_link?: {
      entity: {
        id: string;
        status: string;
        amount: number;
        amount_paid: number;
      };
    };
    payment?: {
      entity: {
        id: string;
        status: string;
        amount: number;
        method: string;
        error_code?: string;
        error_description?: string;
      };
    };
  };
}

// ─── Refund ──────────────────────────────────────────────────────────

export interface InitiateRefundRequest {
  amount: number;
  reason: string;
}

export interface RefundResponse {
  order: Order;
  event: OrderEvent;
}
