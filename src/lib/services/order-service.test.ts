import { describe, it, expect, vi } from "vitest";
import { OrderService, TransitionError, type OrderRepository } from "./order-service";
import type { Order, OrderEvent } from "@/types/order";

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "order-1",
    user_id: null,
    prescription_url: "https://example.com/rx.pdf",
    status: "uploaded",
    price: null,
    payment_status: "pending",
    payment_link: null,
    razorpay_payment_link_id: null,
    notes: null,
    refund_amount: null,
    refund_reason: null,
    refund_id: null,
    refunded_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeEventFromPayload(
  payload: Omit<OrderEvent, "id" | "created_at">,
): OrderEvent {
  return {
    id: `evt-${Math.random().toString(36).slice(2)}`,
    created_at: new Date().toISOString(),
    ...payload,
  };
}

function createMockRepo(order: Order): OrderRepository {
  let current = { ...order };
  return {
    getById: vi.fn(async () => current),
    update: vi.fn(async (_id: string, fields: Partial<Order>) => {
      current = { ...current, ...fields, updated_at: new Date().toISOString() };
      return current;
    }),
    insertEvent: vi.fn(async (payload) => makeEventFromPayload(payload)),
  };
}

// ─── transitionStatus ────────────────────────────────────────────────

describe("OrderService.transitionStatus", () => {
  describe("valid transitions", () => {
    it("transitions uploaded -> under_review", async () => {
      const repo = createMockRepo(makeOrder({ status: "uploaded" }));
      const svc = new OrderService(repo);
      const { order, event } = await svc.transitionStatus("order-1", "under_review");
      expect(order.status).toBe("under_review");
      expect(event.event_type).toBe("status_changed");
      expect(event.from_status).toBe("uploaded");
      expect(event.to_status).toBe("under_review");
      expect(repo.update).toHaveBeenCalledWith("order-1", { status: "under_review" });
    });

    it("transitions under_review -> approved", async () => {
      const repo = createMockRepo(makeOrder({ status: "under_review" }));
      const svc = new OrderService(repo);
      const { order } = await svc.transitionStatus("order-1", "approved");
      expect(order.status).toBe("approved");
    });

    it("transitions under_review -> rejected", async () => {
      const repo = createMockRepo(makeOrder({ status: "under_review" }));
      const svc = new OrderService(repo);
      const { order } = await svc.transitionStatus("order-1", "rejected");
      expect(order.status).toBe("rejected");
    });

    it("reopens rejected -> under_review", async () => {
      const repo = createMockRepo(makeOrder({ status: "rejected" }));
      const svc = new OrderService(repo);
      const { order, event } = await svc.transitionStatus(
        "order-1",
        "under_review",
        { reason: "resubmitted_prescription" },
      );
      expect(order.status).toBe("under_review");
      expect(event.from_status).toBe("rejected");
      expect(event.to_status).toBe("under_review");
    });

    it("transitions approved -> quoted with valid price", async () => {
      const repo = createMockRepo(makeOrder({ status: "approved", price: 300 }));
      const svc = new OrderService(repo);
      const { order } = await svc.transitionStatus("order-1", "quoted");
      expect(order.status).toBe("quoted");
    });

    it("transitions quoted -> paid with payment_link", async () => {
      const repo = createMockRepo(
        makeOrder({ status: "quoted", price: 300, payment_link: "https://rzp.io/i/test" }),
      );
      const svc = new OrderService(repo);
      const { order } = await svc.transitionStatus("order-1", "paid");
      expect(order.status).toBe("paid");
      expect(order.payment_status).toBe("paid");
    });

    it("transitions paid -> fulfilled with payment confirmed", async () => {
      const repo = createMockRepo(makeOrder({ status: "paid", payment_status: "paid" }));
      const svc = new OrderService(repo);
      const { order } = await svc.transitionStatus("order-1", "fulfilled");
      expect(order.status).toBe("fulfilled");
    });
  });

  describe("rejected transitions", () => {
    it("rejects uploaded -> approved (skip)", async () => {
      const repo = createMockRepo(makeOrder({ status: "uploaded" }));
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("order-1", "approved")).rejects.toThrow(TransitionError);
    });

    it("rejects approved -> quoted without price (INVALID_PRICE)", async () => {
      const repo = createMockRepo(makeOrder({ status: "approved" }));
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("order-1", "quoted")).rejects.toThrow(TransitionError);
      try {
        await svc.transitionStatus("order-1", "quoted");
      } catch (e) {
        expect((e as TransitionError).code).toBe("INVALID_PRICE");
      }
    });

    it("rejects approved -> quoted with price = 0", async () => {
      const repo = createMockRepo(makeOrder({ status: "approved", price: 0 }));
      const svc = new OrderService(repo);
      try {
        await svc.transitionStatus("order-1", "quoted");
      } catch (e) {
        expect((e as TransitionError).code).toBe("INVALID_PRICE");
      }
    });

    it("rejects approved -> quoted with negative price", async () => {
      const repo = createMockRepo(makeOrder({ status: "approved", price: -10 }));
      const svc = new OrderService(repo);
      try {
        await svc.transitionStatus("order-1", "quoted");
      } catch (e) {
        expect((e as TransitionError).code).toBe("INVALID_PRICE");
      }
    });

    it("rejects quoted -> paid without payment_link (QUOTE_REQUIRED)", async () => {
      const repo = createMockRepo(makeOrder({ status: "quoted", price: 300 }));
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("order-1", "paid")).rejects.toThrow(TransitionError);
      try {
        await svc.transitionStatus("order-1", "paid");
      } catch (e) {
        expect((e as TransitionError).code).toBe("QUOTE_REQUIRED");
      }
    });

    it("rejects paid -> fulfilled with payment_status=pending (PAYMENT_REQUIRED)", async () => {
      const repo = createMockRepo(makeOrder({ status: "paid", payment_status: "pending" }));
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("order-1", "fulfilled")).rejects.toThrow(TransitionError);
      try {
        await svc.transitionStatus("order-1", "fulfilled");
      } catch (e) {
        expect((e as TransitionError).code).toBe("PAYMENT_REQUIRED");
      }
    });

    it("rejects paid -> fulfilled with payment_status=failed", async () => {
      const repo = createMockRepo(makeOrder({ status: "paid", payment_status: "failed" }));
      const svc = new OrderService(repo);
      try {
        await svc.transitionStatus("order-1", "fulfilled");
      } catch (e) {
        expect((e as TransitionError).code).toBe("PAYMENT_REQUIRED");
      }
    });

    it("rejects transition from fulfilled (terminal)", async () => {
      const repo = createMockRepo(makeOrder({ status: "fulfilled", payment_status: "paid" }));
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("order-1", "paid")).rejects.toThrow(TransitionError);
    });

    it("rejects going backwards from paid to quoted", async () => {
      const repo = createMockRepo(
        makeOrder({ status: "paid", payment_status: "paid", price: 500, payment_link: "https://rzp.io/test" }),
      );
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("order-1", "quoted")).rejects.toThrow(TransitionError);
    });
  });

  describe("order not found", () => {
    it("throws when order does not exist", async () => {
      const repo: OrderRepository = {
        getById: vi.fn(async () => null),
        update: vi.fn(),
        insertEvent: vi.fn(),
      };
      const svc = new OrderService(repo);
      await expect(svc.transitionStatus("nonexistent", "under_review")).rejects.toThrow(
        "Order not found",
      );
    });
  });
});

// ─── recordPaymentLinkGenerated ──────────────────────────────────────

describe("OrderService.recordPaymentLinkGenerated", () => {
  it("records payment link for quoted order", async () => {
    const repo = createMockRepo(makeOrder({ status: "quoted", price: 300 }));
    const svc = new OrderService(repo);
    const { order, event } = await svc.recordPaymentLinkGenerated(
      "order-1",
      "https://rzp.io/i/abc",
      "plink_abc",
    );
    expect(order.payment_link).toBe("https://rzp.io/i/abc");
    expect(event.event_type).toBe("payment_link_created");
  });

  it("rejects payment link for non-quoted order", async () => {
    const repo = createMockRepo(makeOrder({ status: "approved" }));
    const svc = new OrderService(repo);
    await expect(
      svc.recordPaymentLinkGenerated("order-1", "https://rzp.io/i/abc"),
    ).rejects.toThrow(TransitionError);
  });
});

// ─── recordPaymentSuccess ────────────────────────────────────────────

describe("OrderService.recordPaymentSuccess", () => {
  it("sets order to paid with payment event", async () => {
    const repo = createMockRepo(
      makeOrder({ status: "quoted", price: 300, payment_link: "https://rzp.io/i/test" }),
    );
    const svc = new OrderService(repo);
    const { order, event } = await svc.recordPaymentSuccess("order-1", "pay_xyz", 300);
    expect(order.status).toBe("paid");
    expect(order.payment_status).toBe("paid");
    expect(event.event_type).toBe("payment_paid");
    expect(event.metadata).toMatchObject({ razorpay_payment_id: "pay_xyz", amount: 300 });
  });

  it("rejects payment for non-quoted order", async () => {
    const repo = createMockRepo(makeOrder({ status: "approved" }));
    const svc = new OrderService(repo);
    await expect(svc.recordPaymentSuccess("order-1", "pay_xyz", 300)).rejects.toThrow(
      TransitionError,
    );
  });
});

// ─── recordPaymentFailure ────────────────────────────────────────────

describe("OrderService.recordPaymentFailure", () => {
  it("sets payment_status to failed", async () => {
    const repo = createMockRepo(
      makeOrder({ status: "quoted", price: 300, payment_link: "https://rzp.io/i/test" }),
    );
    const svc = new OrderService(repo);
    const { order, event } = await svc.recordPaymentFailure(
      "order-1",
      "BAD_REQUEST_ERROR",
      "Card declined",
    );
    expect(order.payment_status).toBe("failed");
    expect(event.event_type).toBe("payment_failed");
  });

  it("allows retry: payment can succeed after previous failure", async () => {
    const repo = createMockRepo(
      makeOrder({
        status: "quoted",
        price: 300,
        payment_link: "https://rzp.io/i/test",
        payment_status: "failed",
      }),
    );
    const svc = new OrderService(repo);
    const { order } = await svc.recordPaymentSuccess("order-1", "pay_retry_ok", 300);
    expect(order.status).toBe("paid");
    expect(order.payment_status).toBe("paid");
  });
});

// ─── recordRefund ────────────────────────────────────────────────────

describe("OrderService.recordRefund", () => {
  it("records refund for fulfilled order", async () => {
    const repo = createMockRepo(makeOrder({ status: "fulfilled", payment_status: "paid" }));
    const svc = new OrderService(repo);
    const { order, event } = await svc.recordRefund("order-1", "rfnd_123", 500, "bad_quality");
    expect(order.payment_status).toBe("refunded");
    expect(order.refund_id).toBe("rfnd_123");
    expect(order.refund_amount).toBe(500);
    expect(event.event_type).toBe("refund_completed");
    expect(event.metadata).toMatchObject({ refund_id: "rfnd_123", amount: 500 });
  });

  it("rejects refund for unpaid order", async () => {
    const repo = createMockRepo(makeOrder({ status: "approved" }));
    const svc = new OrderService(repo);
    await expect(svc.recordRefund("order-1", "rfnd_123", 500, "reason")).rejects.toThrow(
      TransitionError,
    );
  });
});

// ─── Manual Handoff (Phase 1) ────────────────────────────────────────

describe("OrderService manual handoff (Phase 1)", () => {
  it("records sent_to_seller for paid order", async () => {
    const repo = createMockRepo(makeOrder({ status: "paid", payment_status: "paid" }));
    const svc = new OrderService(repo);
    const { event } = await svc.recordHandoffSent("order-1", "City Pharma", "REF-001");
    expect(event.event_type).toBe("sent_to_seller");
    expect(event.metadata).toMatchObject({
      pharmacy_name: "City Pharma",
      reference_id: "REF-001",
    });
  });

  it("rejects handoff for non-paid order", async () => {
    const repo = createMockRepo(makeOrder({ status: "quoted", price: 300 }));
    const svc = new OrderService(repo);
    await expect(svc.recordHandoffSent("order-1", "X")).rejects.toThrow(TransitionError);
  });

  it("records handoff_confirmed event", async () => {
    const repo = createMockRepo(makeOrder({ status: "paid", payment_status: "paid" }));
    const svc = new OrderService(repo);
    const { event } = await svc.recordHandoffConfirmed("order-1", "TRK-001");
    expect(event.event_type).toBe("handoff_confirmed");
    expect(event.metadata).toMatchObject({ reference_id: "TRK-001" });
  });
});

// ─── Full Happy Path ─────────────────────────────────────────────────

describe("OrderService — full happy path", () => {
  it("walks an order through the entire lifecycle", async () => {
    let order = makeOrder();
    const events: OrderEvent[] = [];

    const repo: OrderRepository = {
      getById: vi.fn(async () => order),
      update: vi.fn(async (_id: string, fields: Partial<Order>) => {
        order = { ...order, ...fields, updated_at: new Date().toISOString() };
        return order;
      }),
      insertEvent: vi.fn(async (payload) => {
        const evt = makeEventFromPayload(payload);
        events.push(evt);
        return evt;
      }),
    };
    const svc = new OrderService(repo);

    await svc.transitionStatus("order-1", "under_review");
    expect(order.status).toBe("under_review");

    await svc.transitionStatus("order-1", "approved");
    expect(order.status).toBe("approved");

    order.price = 450;
    await svc.transitionStatus("order-1", "quoted");
    expect(order.status).toBe("quoted");

    await svc.recordPaymentLinkGenerated("order-1", "https://rzp.io/i/link123", "plink_123");
    expect(order.payment_link).toBe("https://rzp.io/i/link123");

    await svc.recordPaymentSuccess("order-1", "pay_success_1", 450);
    expect(order.status).toBe("paid");
    expect(order.payment_status).toBe("paid");

    await svc.recordHandoffSent("order-1", "MedPharm", "REF-002");
    await svc.recordHandoffConfirmed("order-1", "REF-002");

    await svc.transitionStatus("order-1", "fulfilled");
    expect(order.status).toBe("fulfilled");

    expect(events).toHaveLength(8);
    expect(events.map((e) => e.event_type)).toEqual([
      "status_changed",
      "status_changed",
      "status_changed",
      "payment_link_created",
      "payment_paid",
      "sent_to_seller",
      "handoff_confirmed",
      "status_changed",
    ]);
  });
});

// ─── Rejected + Reopen Path ──────────────────────────────────────────

describe("OrderService — rejected + reopen path", () => {
  it("supports reject then reopen flow", async () => {
    let order = makeOrder({ status: "under_review" });
    const events: OrderEvent[] = [];

    const repo: OrderRepository = {
      getById: vi.fn(async () => order),
      update: vi.fn(async (_id: string, fields: Partial<Order>) => {
        order = { ...order, ...fields, updated_at: new Date().toISOString() };
        return order;
      }),
      insertEvent: vi.fn(async (payload) => {
        const evt = makeEventFromPayload(payload);
        events.push(evt);
        return evt;
      }),
    };
    const svc = new OrderService(repo);

    await svc.transitionStatus("order-1", "rejected");
    expect(order.status).toBe("rejected");

    await svc.transitionStatus("order-1", "under_review", {
      reason: "prescription_resubmitted",
    });
    expect(order.status).toBe("under_review");

    await svc.transitionStatus("order-1", "approved");
    expect(order.status).toBe("approved");

    expect(events).toHaveLength(3);
    expect(events[1].from_status).toBe("rejected");
    expect(events[1].to_status).toBe("under_review");
  });
});
