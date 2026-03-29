import { describe, it, expect } from "vitest";
import { buildOrderEvent } from "./order-events";

describe("buildOrderEvent", () => {
  it("builds a status_changed event with from/to", () => {
    const event = buildOrderEvent({
      order_id: "order-1",
      event_type: "status_changed",
      from_status: "uploaded",
      to_status: "under_review",
      metadata: { reason: "review started" },
      actor: "system",
    });

    expect(event.order_id).toBe("order-1");
    expect(event.event_type).toBe("status_changed");
    expect(event.from_status).toBe("uploaded");
    expect(event.to_status).toBe("under_review");
    expect(event.metadata).toEqual({ reason: "review started" });
    expect(event.actor).toBe("system");
  });

  it("defaults optional fields to null/{}", () => {
    const event = buildOrderEvent({
      order_id: "order-2",
      event_type: "payment_paid",
      metadata: { razorpay_payment_id: "pay_123", amount: 500 },
    });

    expect(event.from_status).toBeNull();
    expect(event.to_status).toBeNull();
    expect(event.actor).toBeNull();
    expect(event.metadata).toEqual({ razorpay_payment_id: "pay_123", amount: 500 });
  });

  it("defaults metadata to empty object when not provided", () => {
    const event = buildOrderEvent({
      order_id: "order-3",
      event_type: "note_added",
    });

    expect(event.metadata).toEqual({});
  });

  it("builds a refund event with proper metadata", () => {
    const event = buildOrderEvent({
      order_id: "order-4",
      event_type: "refund_initiated",
      metadata: { amount: 250, reason: "bad fulfillment" },
      actor: "ops-team",
    });

    expect(event.event_type).toBe("refund_initiated");
    expect(event.metadata).toEqual({ amount: 250, reason: "bad fulfillment" });
    expect(event.actor).toBe("ops-team");
  });

  it("builds a Phase 1 manual handoff event", () => {
    const event = buildOrderEvent({
      order_id: "order-5",
      event_type: "sent_to_seller",
      metadata: { pharmacy_name: "MedPlus", reference_id: "REF-001" },
      actor: "ops-admin",
    });

    expect(event.event_type).toBe("sent_to_seller");
    expect(event.metadata).toEqual({
      pharmacy_name: "MedPlus",
      reference_id: "REF-001",
    });
  });
});
