import { MENU_GRADUATION_THRESHOLDS } from "./constants";

export interface MenuEligibilityMetrics {
  completedBatches: number;
  totalBatchesAttempted: number;
  totalConfirmedOrders: number;
  totalRequests: number;
  cumulativeProfit: number;
  avgContributionPerMeal: number;
  avgRating: number;
  fulfilmentRate: number; // 0-1
  repeatPurchaseRate: number; // 0-1
  priceAcceptanceRate: number; // 0-1
}

export interface ThresholdCheck {
  key: string;
  label: string;
  actualLabel: string;
  targetLabel: string;
  passed: boolean;
}

export interface MenuEligibilityResult {
  meetsAllThresholds: boolean;
  recommendedStatus: "PENDING_REVIEW" | "NOT_READY";
  checks: ThresholdCheck[];
  requestConversionRate: number;
  summary: string;
}

/**
 * Transparent, rule-based Permanent Menu Discovery Engine.
 * Never recommends permanent listing after a single profitable batch.
 */
export function evaluateMenuEligibility(
  metrics: MenuEligibilityMetrics,
  thresholds = MENU_GRADUATION_THRESHOLDS
): MenuEligibilityResult {
  const requestConversionRate =
    metrics.totalRequests > 0
      ? Number((metrics.totalConfirmedOrders / metrics.totalRequests).toFixed(3))
      : 0;

  const checks: ThresholdCheck[] = [
    {
      key: "completed_batches",
      label: "Completed batches",
      actualLabel: `${metrics.completedBatches} batch${metrics.completedBatches === 1 ? "" : "es"}`,
      targetLabel: `≥ ${thresholds.minCompletedBatches} batches`,
      passed: metrics.completedBatches >= thresholds.minCompletedBatches,
    },
    {
      key: "positive_profit",
      label: "Cumulative batch profit",
      actualLabel: `₹${Math.round(metrics.cumulativeProfit)}`,
      targetLabel: "> ₹0 across batches",
      passed: metrics.cumulativeProfit >= thresholds.minCumulativeProfit,
    },
    {
      key: "fulfilment_rate",
      label: "Fulfilment reliability",
      actualLabel: `${Math.round(metrics.fulfilmentRate * 100)}%`,
      targetLabel: `≥ ${Math.round(thresholds.minFulfilmentRate * 100)}%`,
      passed: metrics.fulfilmentRate >= thresholds.minFulfilmentRate,
    },
    {
      key: "repeat_rate",
      label: "Repeat purchase rate",
      actualLabel: `${Math.round(metrics.repeatPurchaseRate * 100)}%`,
      targetLabel: `≥ ${Math.round(thresholds.minRepeatPurchaseRate * 100)}%`,
      passed: metrics.repeatPurchaseRate >= thresholds.minRepeatPurchaseRate,
    },
    {
      key: "avg_rating",
      label: "Average rating",
      actualLabel: metrics.avgRating > 0 ? `${metrics.avgRating.toFixed(1)} / 5` : "No ratings",
      targetLabel: `≥ ${thresholds.minAverageRating.toFixed(1)} / 5`,
      passed: metrics.avgRating >= thresholds.minAverageRating,
    },
  ];

  const meetsAllThresholds = checks.every((c) => c.passed);
  const failedLabels = checks.filter((c) => !c.passed).map((c) => c.label.toLowerCase());

  const summary = meetsAllThresholds
    ? `Passed all ${checks.length} proposed pilot thresholds across ${metrics.completedBatches} completed batches. Ready for partner review to add as a regular menu item.`
    : `Not yet eligible for permanent listing. Pending: ${failedLabels.join(", ")}.`;

  return {
    meetsAllThresholds,
    recommendedStatus: meetsAllThresholds ? "PENDING_REVIEW" : "NOT_READY",
    checks,
    requestConversionRate,
    summary,
  };
}
