import {
  type OrderStatus,
  VALID_STATUS_TRANSITIONS,
  isValidStatusTransition,
} from "@/types/order";

export class InvalidStatusTransitionError extends Error {
  constructor(
    public readonly from: OrderStatus,
    public readonly to: OrderStatus,
  ) {
    super(`Invalid status transition: ${from} → ${to}`);
    this.name = "InvalidStatusTransitionError";
  }
}

export function assertValidTransition(from: OrderStatus, to: OrderStatus): void {
  if (!isValidStatusTransition(from, to)) {
    throw new InvalidStatusTransitionError(from, to);
  }
}

export function getNextStatuses(current: OrderStatus): readonly OrderStatus[] {
  return VALID_STATUS_TRANSITIONS[current];
}
