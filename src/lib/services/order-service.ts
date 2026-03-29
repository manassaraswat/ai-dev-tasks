import type { Order, OrderEvent, OrderStatus, PaymentStatus } from "@/types/order";
import { isPaymentEligibleStatus, isRefundableStatus } from "@/types/order";
import {
  assertValidTransition,
  InvalidStatusTransitionError,
} from "@/lib/domain/order-state-machine";
import {
  buildOrderEvent,
  type CreateOrderEventInput,
} from "@/lib/domain/order-events";

export type TransitionErrorCode =
  | "INVALID_TRANSITION"
  | "QUOTE_REQUIRED"
  | "INVALID_PRICE"
  | "PAYMENT_REQUIRED";

export class TransitionError extends Error {
  constructor(
    public readonly code: TransitionErrorCode,
    message: string,
    public readonly from: OrderStatus,
    public readonly to: OrderStatus,
  ) {
    super(message);
    this.name = "TransitionError";
  }
}

export interface OrderRepository {
  getById(id: string): Promise<Order | null>;
  update(id: string, fields: Partial<Order>): Promise<Order>;
  insertEvent(event: Omit<OrderEvent, "id" | "created_at">): Promise<OrderEvent>;
}

export class OrderService {
  constructor(private readonly repo: OrderRepository) {}

  async transitionStatus(
    orderId: string,
    toStatus: OrderStatus,
    metadata?: Record<string, unknown>,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);
    const fromStatus = order.status;

    this.validateTransition(order, toStatus);

    const paymentFields = this.derivePaymentFields(toStatus);

    const updated = await this.repo.update(orderId, {
      status: toStatus,
      ...paymentFields,
    });

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "status_changed",
      from_status: fromStatus,
      to_status: toStatus,
      metadata: metadata as Record<string, unknown>,
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order: updated, event };
  }

  async recordPaymentLinkGenerated(
    orderId: string,
    paymentLink: string,
    razorpayPaymentLinkId?: string,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);

    if (!isPaymentEligibleStatus(order.status)) {
      throw new TransitionError(
        "QUOTE_REQUIRED",
        `Payment link can only be generated for "quoted" orders (current: "${order.status}").`,
        order.status,
        order.status,
      );
    }

    const updated = await this.repo.update(orderId, {
      payment_link: paymentLink,
      ...(razorpayPaymentLinkId
        ? { razorpay_payment_link_id: razorpayPaymentLinkId }
        : {}),
    });

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "payment_link_created",
      metadata: {
        payment_link: paymentLink,
        razorpay_payment_link_id: razorpayPaymentLinkId ?? "",
      },
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order: updated, event };
  }

  async recordPaymentSuccess(
    orderId: string,
    razorpayPaymentId: string,
    amount: number,
    method?: string,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);

    this.validateTransition(order, "paid");

    const updated = await this.repo.update(orderId, {
      status: "paid" as OrderStatus,
      payment_status: "paid" as PaymentStatus,
    });

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "payment_paid",
      metadata: { razorpay_payment_id: razorpayPaymentId, amount, method },
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order: updated, event };
  }

  async recordPaymentFailure(
    orderId: string,
    errorCode?: string,
    errorDescription?: string,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);

    const updated = await this.repo.update(orderId, {
      payment_status: "failed" as PaymentStatus,
    });

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "payment_failed",
      metadata: {
        error_code: errorCode,
        error_description: errorDescription,
      },
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order: updated, event };
  }

  async recordRefund(
    orderId: string,
    refundId: string,
    amount: number,
    reason: string,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);

    if (!isRefundableStatus(order.status)) {
      throw new TransitionError(
        "PAYMENT_REQUIRED",
        `Refunds only apply to fulfilled orders (current: "${order.status}").`,
        order.status,
        order.status,
      );
    }

    const updated = await this.repo.update(orderId, {
      refund_id: refundId,
      refund_amount: amount,
      refund_reason: reason,
      refunded_at: new Date().toISOString(),
      payment_status: "refunded" as PaymentStatus,
    });

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "refund_completed",
      metadata: { refund_id: refundId, amount },
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order: updated, event };
  }

  async recordHandoffSent(
    orderId: string,
    pharmacyName: string,
    referenceId?: string,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);

    if (order.status !== "paid") {
      throw new TransitionError(
        "PAYMENT_REQUIRED",
        `Handoff can only be initiated for paid orders (current: "${order.status}").`,
        order.status,
        order.status,
      );
    }

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "sent_to_seller",
      metadata: { pharmacy_name: pharmacyName, reference_id: referenceId },
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order, event };
  }

  async recordHandoffConfirmed(
    orderId: string,
    referenceId?: string,
  ): Promise<{ order: Order; event: OrderEvent }> {
    const order = await this.requireOrder(orderId);

    const eventPayload = buildOrderEvent({
      order_id: orderId,
      event_type: "handoff_confirmed",
      metadata: { reference_id: referenceId },
      actor: "system",
    });

    const event = await this.repo.insertEvent(eventPayload);

    return { order, event };
  }

  private requireOrder(id: string): Promise<Order> {
    return this.repo.getById(id).then((order) => {
      if (!order) {
        throw new Error(`Order not found: ${id}`);
      }
      return order;
    });
  }

  private validateTransition(order: Order, to: OrderStatus): void {
    try {
      assertValidTransition(order.status, to);
    } catch (e) {
      if (e instanceof InvalidStatusTransitionError) {
        throw new TransitionError(
          "INVALID_TRANSITION",
          e.message,
          e.from,
          e.to,
        );
      }
      throw e;
    }

    if (to === "quoted") {
      if (order.price == null || order.price <= 0) {
        throw new TransitionError(
          "INVALID_PRICE",
          `Cannot move to "quoted" without a valid price (got ${order.price}). Price must be > 0.`,
          order.status,
          to,
        );
      }
    }

    if (to === "paid") {
      if (!order.payment_link) {
        throw new TransitionError(
          "QUOTE_REQUIRED",
          `Cannot move to "paid" without a payment link. Generate a payment link first.`,
          order.status,
          to,
        );
      }
    }

    if (to === "fulfilled") {
      if (order.payment_status !== "paid") {
        throw new TransitionError(
          "PAYMENT_REQUIRED",
          `Cannot fulfill order without confirmed payment (payment_status is "${order.payment_status}").`,
          order.status,
          to,
        );
      }
    }
  }

  private derivePaymentFields(
    toStatus: OrderStatus,
  ): Partial<Pick<Order, "payment_status">> {
    if (toStatus === "paid") {
      return { payment_status: "paid" as PaymentStatus };
    }
    return {};
  }
}
