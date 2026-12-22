export const USER_ROLES = ["STUDENT", "RESTAURANT", "OPERATIONS"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const DIETARY_TYPES = ["VEG", "NON_VEG", "EGGETARIAN"] as const;
export type DietaryType = (typeof DIETARY_TYPES)[number];

export const AVAILABILITY_STATUSES = ["AVAILABLE", "UNAVAILABLE", "UNCERTAIN"] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

export const CAMPAIGN_STATUSES = [
  "REQUESTED",
  "DEMAND_COLLECTED",
  "QUOTATION_RECEIVED",
  "CONFIRMATION_OPEN",
  "THRESHOLD_REACHED",
  "RESTAURANT_ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "FULFILLED",
  "REVIEWED",
  "MENU_ELIGIBLE",
  // Failure / terminal non-fulfilment statuses
  "INSUFFICIENT_DEMAND",
  "NO_SUITABLE_RESTAURANT",
  "QUOTE_ABOVE_BUDGET",
  "RESTAURANT_REJECTED",
  "EXPIRED",
  "RESTAURANT_CANCELLED",
  "FAILED_FULFILMENT",
] as const;

export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const FAILURE_STATUSES: CampaignStatus[] = [
  "INSUFFICIENT_DEMAND",
  "NO_SUITABLE_RESTAURANT",
  "QUOTE_ABOVE_BUDGET",
  "RESTAURANT_REJECTED",
  "EXPIRED",
  "RESTAURANT_CANCELLED",
  "FAILED_FULFILMENT",
];

export const ACTIVE_LIFECYCLE_STEPS: { status: CampaignStatus; label: string; shortLabel: string }[] = [
  { status: "REQUESTED", label: "Requested", shortLabel: "Requested" },
  { status: "DEMAND_COLLECTED", label: "Demand collected", shortLabel: "Demand" },
  { status: "QUOTATION_RECEIVED", label: "Restaurant quote received", shortLabel: "Quoted" },
  { status: "CONFIRMATION_OPEN", label: "Student confirmation open", shortLabel: "Confirming" },
  { status: "THRESHOLD_REACHED", label: "Minimum batch threshold reached", shortLabel: "Viable" },
  { status: "RESTAURANT_ACCEPTED", label: "Restaurant accepted", shortLabel: "Accepted" },
  { status: "PREPARING", label: "Preparing", shortLabel: "Preparing" },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery", shortLabel: "Delivery" },
  { status: "FULFILLED", label: "Fulfilled", shortLabel: "Fulfilled" },
  { status: "REVIEWED", label: "Reviewed", shortLabel: "Reviewed" },
  { status: "MENU_ELIGIBLE", label: "Eligible for menu listing", shortLabel: "Menu ready" },
];

export const CAMPAIGN_STATUS_META: Record<
  CampaignStatus,
  { label: string; tone: "neutral" | "brand" | "forest" | "amber" | "crimson"; description: string }
> = {
  REQUESTED: {
    label: "Requested",
    tone: "neutral",
    description: "Initial student request captured. Gathering compatible demand.",
  },
  DEMAND_COLLECTED: {
    label: "Demand collected",
    tone: "amber",
    description: "Compatible campus requests pooled and shared with suitable partner kitchens.",
  },
  QUOTATION_RECEIVED: {
    label: "Quote received",
    tone: "brand",
    description: "A restaurant partner submitted a batch offer pending review.",
  },
  CONFIRMATION_OPEN: {
    label: "Confirmation open",
    tone: "brand",
    description: "Students can confirm orders at the quoted price. Production locks until break-even.",
  },
  THRESHOLD_REACHED: {
    label: "Batch viable",
    tone: "forest",
    description: "Minimum profitable order quantity met. Restaurant can now accept production.",
  },
  RESTAURANT_ACCEPTED: {
    label: "Restaurant accepted",
    tone: "forest",
    description: "Partner confirmed ingredients and locked the batch into kitchen schedule.",
  },
  PREPARING: {
    label: "Preparing",
    tone: "brand",
    description: "Fresh batch is being cooked in the partner kitchen.",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for delivery",
    tone: "brand",
    description: "Packed meals are en route to campus drop points.",
  },
  FULFILLED: {
    label: "Fulfilled",
    tone: "forest",
    description: "Meals delivered to students. Feedback and repeat-intent collection open.",
  },
  REVIEWED: {
    label: "Reviewed",
    tone: "forest",
    description: "Post-batch ratings recorded. Evaluating repeat demand and fulfilment metrics.",
  },
  MENU_ELIGIBLE: {
    label: "Eligible for menu",
    tone: "forest",
    description: "Passed proposed pilot thresholds across multiple batches for regular menu listing.",
  },
  INSUFFICIENT_DEMAND: {
    label: "Insufficient demand",
    tone: "crimson",
    description: "Did not reach minimum profitable batch quantity before cutoff. No orders charged.",
  },
  NO_SUITABLE_RESTAURANT: {
    label: "No partner found",
    tone: "amber",
    description: "No nearby restaurant had capacity or cuisine fit for this batch window.",
  },
  QUOTE_ABOVE_BUDGET: {
    label: "Quote above budget",
    tone: "amber",
    description: "Quoted selling price exceeded compatible student maximum budgets.",
  },
  RESTAURANT_REJECTED: {
    label: "Restaurant declined",
    tone: "crimson",
    description: "Partner declined the batch. Requests remain eligible for re-matching.",
  },
  EXPIRED: {
    label: "Offer expired",
    tone: "amber",
    description: "Quotation expired before confirmation threshold was completed.",
  },
  RESTAURANT_CANCELLED: {
    label: "Cancelled by kitchen",
    tone: "crimson",
    description: "Partner cancelled after confirmation. All simulated commitments released.",
  },
  FAILED_FULFILMENT: {
    label: "Fulfilment failed",
    tone: "crimson",
    description: "Delivery could not be completed. Excluded from positive menu graduation metrics.",
  },
};

export const MENU_GRADUATION_THRESHOLDS = {
  minCompletedBatches: 3,
  minCumulativeProfit: 1, // strictly positive contribution across completed batches
  minFulfilmentRate: 0.9, // 90%
  minRepeatPurchaseRate: 0.25, // 25%
  minAverageRating: 4.0,
  label: "Proposed pilot thresholds (configurable, not validated commercial benchmarks)",
} as const;

export const MODELLED_EXPANSION_SCENARIO = {
  campusCatchments: 100,
  batchesPerMonthPerCampus: 4,
  mealsPerBatch: 24,
  pricePerMeal: 149,
  get monthlyOrders() {
    return this.campusCatchments * this.batchesPerMonthPerCampus * this.mealsPerBatch;
  },
  get monthlyGrossFoodSales() {
    return this.monthlyOrders * this.pricePerMeal;
  },
  disclaimer:
    "Modelled expansion scenario for Food for Thought 2.0 discussion only. Does not represent measured results, Swiggy revenue, or net incremental profit.",
} as const;
