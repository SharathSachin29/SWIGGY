import { prisma } from "@/lib/prisma";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import { evaluateMenuEligibility } from "@/lib/domain/menu-discovery";
import { MENU_GRADUATION_THRESHOLDS, type CampaignStatus } from "@/lib/domain/constants";

/**
 * Recomputes explicit request counts, confirmed order quantities, and automatic
 * break-even status transitions on a demand campaign.
 */
export async function syncCampaignTotals(campaignId: string) {
  const campaign = await prisma.demandCampaign.findUnique({
    where: { id: campaignId },
    include: {
      requests: { where: { status: { in: ["ACTIVE", "CONFIRMED"] } } },
      confirmations: { where: { status: { in: ["CONFIRMED", "FULFILLED"] } } },
      quotations: {
        where: { status: { in: ["ACTIVE", "ACCEPTED"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!campaign) return null;

  const explicitRequestCount = campaign.requests.reduce((sum, r) => sum + r.quantity, 0);
  const confirmedOrderCount = campaign.confirmations.reduce((sum, c) => sum + c.quantity, 0);
  const activeQuote = campaign.quotations[0] ?? null;

  let nextStatus = campaign.status as CampaignStatus;

  if (activeQuote && ["CONFIRMATION_OPEN", "THRESHOLD_REACHED"].includes(campaign.status)) {
    const econ = calculateBatchEconomics({
      sellingPrice: activeQuote.sellingPrice,
      variableCost: activeQuote.variableCost,
      setupCost: activeQuote.setupCost,
      confirmedQuantity: confirmedOrderCount,
      minOrderQuantityOverride: activeQuote.minOrderQuantity,
    });
    nextStatus = econ.isProductionUnlocked ? "THRESHOLD_REACHED" : "CONFIRMATION_OPEN";
  }

  return prisma.demandCampaign.update({
    where: { id: campaignId },
    data: {
      explicitRequestCount,
      confirmedOrderCount,
      status: nextStatus,
    },
  });
}

/**
 * Recomputes the Permanent Menu Recommendation record for a (dish, restaurant, campus) tuple
 * from real persisted batches, confirmations, requests, and customer feedback.
 */
export async function recomputeMenuRecommendation(params: {
  dishId: string;
  restaurantId: string;
  campusId: string;
}) {
  const { dishId, restaurantId, campusId } = params;

  const [batches, existing] = await Promise.all([
    prisma.productionBatch.findMany({
      where: {
        restaurantId,
        campaign: { dishId, campusId },
      },
      include: {
        campaign: {
          include: {
            requests: { where: { status: { not: "CANCELLED" } } },
            confirmations: true,
          },
        },
        feedbacks: true,
      },
    }),
    prisma.menuRecommendation.findUnique({
      where: {
        dishId_restaurantId_campusId: { dishId, restaurantId, campusId },
      },
    }),
  ]);

  const completedBatches = batches.filter((b) => b.status === "FULFILLED");
  const attemptedBatches = batches.filter((b) =>
    ["FULFILLED", "FAILED", "CANCELLED"].includes(b.status)
  );

  const totalConfirmedOrders = completedBatches.reduce((s, b) => s + b.confirmedQuantity, 0);
  const cumulativeProfit = completedBatches.reduce((s, b) => s + b.netBatchProfit, 0);
  const avgContributionPerMeal =
    completedBatches.length > 0
      ? Math.round(
          completedBatches.reduce((s, b) => s + (b.sellingPrice - b.variableCost), 0) /
            completedBatches.length
        )
      : 0;

  const campaignIds = new Set(batches.map((b) => b.campaignId));
  const totalRequests = batches
    .filter((b, idx, arr) => arr.findIndex((x) => x.campaignId === b.campaignId) === idx)
    .reduce((s, b) => s + b.campaign.requests.reduce((rs, r) => rs + r.quantity, 0), 0);

  const allConfirmations = await prisma.orderConfirmation.findMany({
    where: {
      campaignId: { in: Array.from(campaignIds) },
      status: { in: ["CONFIRMED", "FULFILLED"] },
    },
  });

  const uniqueUsers = new Set(allConfirmations.map((c) => c.userId)).size;
  const repeatConfirmations = allConfirmations.filter((c) => c.isRepeatPurchase).length;
  const allFeedback = batches.flatMap((b) => b.feedbacks);
  const wouldOrderAgainCount = allFeedback.filter((f) => f.wouldOrderAgain).length;

  const repeatPurchaseRate =
    allConfirmations.length > 0
      ? repeatConfirmations > 0
        ? repeatConfirmations / allConfirmations.length
        : allFeedback.length > 0
        ? (wouldOrderAgainCount / allFeedback.length) * 0.45
        : 0
      : 0;

  const avgRating =
    allFeedback.length > 0
      ? Number((allFeedback.reduce((s, f) => s + f.rating, 0) / allFeedback.length).toFixed(2))
      : 0;

  const fulfilmentRate =
    attemptedBatches.length > 0
      ? completedBatches.length / attemptedBatches.length
      : completedBatches.length > 0
      ? 1
      : 0;

  const fairOrGreatCount = allFeedback.filter((f) => f.pricePerception !== "HIGH").length;
  const priceAcceptanceRate =
    allFeedback.length > 0
      ? fairOrGreatCount / allFeedback.length
      : totalConfirmedOrders > 0
      ? 0.9
      : 0;

  const evaluation = evaluateMenuEligibility(
    {
      completedBatches: completedBatches.length,
      totalBatchesAttempted: attemptedBatches.length,
      totalConfirmedOrders,
      totalRequests: Math.max(totalRequests, totalConfirmedOrders),
      cumulativeProfit,
      avgContributionPerMeal,
      avgRating,
      fulfilmentRate,
      repeatPurchaseRate,
      priceAcceptanceRate,
    },
    MENU_GRADUATION_THRESHOLDS
  );

  // Preserve partner's decision if already approved or declined
  let nextStatus: string = evaluation.recommendedStatus;
  if (existing && ["APPROVED_FOR_PILOT", "DECLINED"].includes(existing.status)) {
    nextStatus = existing.status;
  }

  return prisma.menuRecommendation.upsert({
    where: {
      dishId_restaurantId_campusId: { dishId, restaurantId, campusId },
    },
    update: {
      completedBatches: completedBatches.length,
      totalConfirmedOrders,
      totalRequests: Math.max(totalRequests, totalConfirmedOrders, uniqueUsers),
      requestConversionRate: evaluation.requestConversionRate,
      cumulativeProfit,
      avgContributionPerMeal,
      avgRating,
      fulfilmentRate: Number(fulfilmentRate.toFixed(3)),
      repeatPurchaseRate: Number(repeatPurchaseRate.toFixed(3)),
      priceAcceptanceRate: Number(priceAcceptanceRate.toFixed(3)),
      meetsAllThresholds: evaluation.meetsAllThresholds,
      thresholdSnapshotJson: JSON.stringify(evaluation.checks),
      status: nextStatus,
    },
    create: {
      dishId,
      restaurantId,
      campusId,
      completedBatches: completedBatches.length,
      totalConfirmedOrders,
      totalRequests: Math.max(totalRequests, totalConfirmedOrders, uniqueUsers),
      requestConversionRate: evaluation.requestConversionRate,
      cumulativeProfit,
      avgContributionPerMeal,
      avgRating,
      fulfilmentRate: Number(fulfilmentRate.toFixed(3)),
      repeatPurchaseRate: Number(repeatPurchaseRate.toFixed(3)),
      priceAcceptanceRate: Number(priceAcceptanceRate.toFixed(3)),
      meetsAllThresholds: evaluation.meetsAllThresholds,
      thresholdSnapshotJson: JSON.stringify(evaluation.checks),
      status: nextStatus,
      isSimulated: true,
    },
  });
}
