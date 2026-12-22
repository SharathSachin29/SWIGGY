import type { CampaignStatus } from "./constants";

const ALLOWED_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  REQUESTED: [
    "DEMAND_COLLECTED",
    "NO_SUITABLE_RESTAURANT",
    "INSUFFICIENT_DEMAND",
    "EXPIRED",
  ],
  DEMAND_COLLECTED: [
    "QUOTATION_RECEIVED",
    "CONFIRMATION_OPEN",
    "NO_SUITABLE_RESTAURANT",
    "INSUFFICIENT_DEMAND",
    "RESTAURANT_REJECTED",
    "EXPIRED",
  ],
  QUOTATION_RECEIVED: [
    "CONFIRMATION_OPEN",
    "QUOTE_ABOVE_BUDGET",
    "RESTAURANT_REJECTED",
    "EXPIRED",
  ],
  CONFIRMATION_OPEN: [
    "THRESHOLD_REACHED",
    "INSUFFICIENT_DEMAND",
    "EXPIRED",
    "RESTAURANT_REJECTED",
    "QUOTE_ABOVE_BUDGET",
  ],
  THRESHOLD_REACHED: [
    "CONFIRMATION_OPEN", // if student cancellations pull below break-even
    "RESTAURANT_ACCEPTED",
    "RESTAURANT_REJECTED",
    "RESTAURANT_CANCELLED",
    "EXPIRED",
  ],
  RESTAURANT_ACCEPTED: ["PREPARING", "RESTAURANT_CANCELLED"],
  PREPARING: ["OUT_FOR_DELIVERY", "FAILED_FULFILMENT"],
  OUT_FOR_DELIVERY: ["FULFILLED", "FAILED_FULFILMENT"],
  FULFILLED: ["REVIEWED", "MENU_ELIGIBLE"],
  REVIEWED: ["MENU_ELIGIBLE"],
  MENU_ELIGIBLE: [],
  INSUFFICIENT_DEMAND: ["DEMAND_COLLECTED"], // allow re-opening in demo / new window
  NO_SUITABLE_RESTAURANT: ["DEMAND_COLLECTED"],
  QUOTE_ABOVE_BUDGET: ["QUOTATION_RECEIVED", "DEMAND_COLLECTED"],
  RESTAURANT_REJECTED: ["DEMAND_COLLECTED", "NO_SUITABLE_RESTAURANT"],
  EXPIRED: ["DEMAND_COLLECTED"],
  RESTAURANT_CANCELLED: ["DEMAND_COLLECTED"],
  FAILED_FULFILMENT: ["DEMAND_COLLECTED"],
};

export function canTransitionCampaign(
  from: CampaignStatus,
  to: CampaignStatus
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidTransition(from: CampaignStatus, to: CampaignStatus): void {
  if (!canTransitionCampaign(from, to)) {
    throw new Error(`Invalid campaign transition: ${from} → ${to}`);
  }
}

export interface ConfirmationGuardInput {
  campaignStatus: CampaignStatus;
  quoteStatus: string;
  quoteExpiresAt: Date;
  quantity: number;
  existingUserConfirmation: boolean;
  currentConfirmedQty: number;
  maxBatchCapacity: number;
  studentMaxBudget: number;
  quotedSellingPrice: number;
}

export function validateOrderConfirmation(input: ConfirmationGuardInput): {
  allowed: boolean;
  error?: string;
} {
  if (input.quantity <= 0 || !Number.isInteger(input.quantity)) {
    return { allowed: false, error: "Order quantity must be a positive whole number." };
  }
  if (input.existingUserConfirmation) {
    return {
      allowed: false,
      error: "Duplicate confirmation blocked: you have already confirmed an order in this campaign.",
    };
  }
  if (!["CONFIRMATION_OPEN", "THRESHOLD_REACHED"].includes(input.campaignStatus)) {
    return {
      allowed: false,
      error: `Campaign is not accepting confirmations (current status: ${input.campaignStatus}).`,
    };
  }
  if (input.quoteStatus !== "ACTIVE" && input.quoteStatus !== "ACCEPTED") {
    return {
      allowed: false,
      error: `Restaurant quotation is not active (status: ${input.quoteStatus}).`,
    };
  }
  if (input.quoteExpiresAt.getTime() <= Date.now()) {
    return {
      allowed: false,
      error: "Cannot confirm an expired restaurant quotation.",
    };
  }
  if (input.currentConfirmedQty + input.quantity > input.maxBatchCapacity) {
    return {
      allowed: false,
      error: `Capacity exceeded: only ${Math.max(
        0,
        input.maxBatchCapacity - input.currentConfirmedQty
      )} meal(s) remaining in this batch.`,
    };
  }
  if (input.studentMaxBudget < input.quotedSellingPrice) {
    return {
      allowed: false,
      error: `Quoted price (₹${input.quotedSellingPrice}) exceeds your maximum budget (₹${input.studentMaxBudget}).`,
    };
  }
  return { allowed: true };
}

export function validateBatchLaunch(params: {
  confirmedQuantity: number;
  minOrderQuantity: number;
  contributionPerMeal: number;
}): { allowed: boolean; error?: string } {
  if (params.contributionPerMeal <= 0) {
    return {
      allowed: false,
      error: "Cannot launch batch with zero or negative contribution per meal.",
    };
  }
  if (params.confirmedQuantity < params.minOrderQuantity) {
    return {
      allowed: false,
      error: `Production locked: ${params.confirmedQuantity} confirmed orders is below the minimum viable threshold of ${params.minOrderQuantity} meals.`,
    };
  }
  return { allowed: true };
}
