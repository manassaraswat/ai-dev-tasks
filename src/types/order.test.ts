import { describe, it, expect } from "vitest";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  ORDER_EVENT_TYPES,
  VALID_STATUS_TRANSITIONS,
  isValidStatusTransition,
  isTerminalStatus,
  isRefundableStatus,
  isPaymentEligibleStatus,
  type OrderStatus,
} from "./order";

describe("OrderStatus enum", () => {
  it("contains all expected statuses in lifecycle order", () => {
    expect(ORDER_STATUSES).toEqual([
      "uploaded",
      "under_review",
      "approved",
      "rejected",
      "quoted",
      "paid",
      "fulfilled",
    ]);
  });
});

describe("PaymentStatus enum", () => {
  it("contains all expected payment statuses", () => {
    expect(PAYMENT_STATUSES).toEqual([
      "pending",
      "paid",
      "failed",
      "refunded",
      "partially_refunded",
    ]);
  });
});

describe("OrderEventType enum", () => {
  it("includes Phase 1 manual handoff events", () => {
    expect(ORDER_EVENT_TYPES).toContain("sent_to_seller");
    expect(ORDER_EVENT_TYPES).toContain("handoff_confirmed");
  });

  it("includes refund events", () => {
    expect(ORDER_EVENT_TYPES).toContain("refund_initiated");
    expect(ORDER_EVENT_TYPES).toContain("refund_completed");
    expect(ORDER_EVENT_TYPES).toContain("refund_failed");
  });
});

describe("VALID_STATUS_TRANSITIONS", () => {
  it("defines transitions for every status", () => {
    for (const status of ORDER_STATUSES) {
      expect(VALID_STATUS_TRANSITIONS).toHaveProperty(status);
    }
  });

  it("follows the happy-path lifecycle", () => {
    const happyPath: OrderStatus[] = [
      "uploaded",
      "under_review",
      "approved",
      "quoted",
      "paid",
      "fulfilled",
    ];

    for (let i = 0; i < happyPath.length - 1; i++) {
      expect(
        VALID_STATUS_TRANSITIONS[happyPath[i]],
        `${happyPath[i]} should transition to ${happyPath[i + 1]}`,
      ).toContain(happyPath[i + 1]);
    }
  });

  it("allows rejected -> under_review (reopen)", () => {
    expect(VALID_STATUS_TRANSITIONS.rejected).toContain("under_review");
  });

  it("does not allow backwards transitions outside reopen", () => {
    expect(VALID_STATUS_TRANSITIONS.approved).not.toContain("uploaded");
    expect(VALID_STATUS_TRANSITIONS.quoted).not.toContain("approved");
    expect(VALID_STATUS_TRANSITIONS.paid).not.toContain("quoted");
  });

  it("fulfilled is terminal", () => {
    expect(VALID_STATUS_TRANSITIONS.fulfilled).toHaveLength(0);
  });
});

describe("isValidStatusTransition", () => {
  it("returns true for valid transitions", () => {
    expect(isValidStatusTransition("uploaded", "under_review")).toBe(true);
    expect(isValidStatusTransition("under_review", "approved")).toBe(true);
    expect(isValidStatusTransition("rejected", "under_review")).toBe(true);
    expect(isValidStatusTransition("approved", "quoted")).toBe(true);
    expect(isValidStatusTransition("quoted", "paid")).toBe(true);
    expect(isValidStatusTransition("paid", "fulfilled")).toBe(true);
  });

  it("returns false for invalid transitions", () => {
    expect(isValidStatusTransition("uploaded", "approved")).toBe(false);
    expect(isValidStatusTransition("uploaded", "paid")).toBe(false);
    expect(isValidStatusTransition("fulfilled", "uploaded")).toBe(false);
    expect(isValidStatusTransition("paid", "uploaded")).toBe(false);
    expect(isValidStatusTransition("quoted", "uploaded")).toBe(false);
  });

  it("returns false for same-status transition", () => {
    for (const status of ORDER_STATUSES) {
      expect(isValidStatusTransition(status, status)).toBe(false);
    }
  });
});

describe("isTerminalStatus", () => {
  it("fulfilled is terminal", () => {
    expect(isTerminalStatus("fulfilled")).toBe(true);
  });

  it("other statuses are not terminal", () => {
    const nonTerminal: OrderStatus[] = [
      "uploaded",
      "under_review",
      "approved",
      "rejected",
      "quoted",
      "paid",
    ];
    for (const s of nonTerminal) {
      expect(isTerminalStatus(s)).toBe(false);
    }
  });
});

describe("isRefundableStatus", () => {
  it("only fulfilled orders are refundable", () => {
    expect(isRefundableStatus("fulfilled")).toBe(true);
    expect(isRefundableStatus("paid")).toBe(false);
    expect(isRefundableStatus("uploaded")).toBe(false);
  });
});

describe("isPaymentEligibleStatus", () => {
  it("only quoted orders can receive a payment link", () => {
    expect(isPaymentEligibleStatus("quoted")).toBe(true);
    expect(isPaymentEligibleStatus("approved")).toBe(false);
    expect(isPaymentEligibleStatus("paid")).toBe(false);
  });
});
