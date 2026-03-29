import { describe, it, expect } from "vitest";
import {
  assertValidTransition,
  getNextStatuses,
  InvalidStatusTransitionError,
} from "./order-state-machine";
import type { OrderStatus } from "@/types/order";

describe("assertValidTransition", () => {
  it("does not throw for valid transitions", () => {
    expect(() => assertValidTransition("uploaded", "under_review")).not.toThrow();
    expect(() => assertValidTransition("rejected", "under_review")).not.toThrow();
    expect(() => assertValidTransition("approved", "quoted")).not.toThrow();
  });

  it("throws InvalidStatusTransitionError for invalid transitions", () => {
    expect(() => assertValidTransition("uploaded", "paid")).toThrow(
      InvalidStatusTransitionError,
    );
    expect(() => assertValidTransition("fulfilled", "uploaded")).toThrow(
      InvalidStatusTransitionError,
    );
  });

  it("includes from/to in error", () => {
    try {
      assertValidTransition("uploaded", "fulfilled");
      expect.fail("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidStatusTransitionError);
      const err = e as InvalidStatusTransitionError;
      expect(err.from).toBe("uploaded");
      expect(err.to).toBe("fulfilled");
      expect(err.message).toContain("uploaded");
      expect(err.message).toContain("fulfilled");
    }
  });
});

describe("getNextStatuses", () => {
  it("returns possible next statuses for uploaded", () => {
    expect(getNextStatuses("uploaded")).toEqual(["under_review"]);
  });

  it("returns both approved and rejected for under_review", () => {
    const next = getNextStatuses("under_review");
    expect(next).toContain("approved");
    expect(next).toContain("rejected");
  });

  it("returns empty for fulfilled", () => {
    expect(getNextStatuses("fulfilled")).toEqual([]);
  });

  it("returns under_review for rejected (reopen path)", () => {
    expect(getNextStatuses("rejected")).toContain("under_review");
  });

  const allStatuses: OrderStatus[] = [
    "uploaded",
    "under_review",
    "approved",
    "rejected",
    "quoted",
    "paid",
    "fulfilled",
  ];

  it("handles every status without error", () => {
    for (const s of allStatuses) {
      expect(() => getNextStatuses(s)).not.toThrow();
    }
  });
});
