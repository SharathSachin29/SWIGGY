import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MODELLED_EXPANSION_SCENARIO, MENU_GRADUATION_THRESHOLDS } from "@/lib/domain/constants";
import { getSwiggyMcpRuntimeStatus } from "@/lib/mcp/adapter";

export async function GET() {
  try {
    const [
      searchLogs,
      campaigns,
      quotations,
      confirmations,
      batches,
      recommendations,
      feedbacks,
      mcpRecords,
      campuses,
      restaurants,
    ] = await Promise.all([
      prisma.unmetSearchLog.findMany({
        include: { matchedDish: { include: { cuisine: true } }, campus: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.demandCampaign.findMany({
        include: { dish: { include: { cuisine: true } }, campus: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.restaurantQuotation.findMany({ include: { restaurant: true } }),
      prisma.orderConfirmation.findMany({ where: { status: { in: ["CONFIRMED", "FULFILLED"] } } }),
      prisma.productionBatch.findMany({
        include: {
          restaurant: true,
          campaign: { include: { dish: true, campus: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.menuRecommendation.findMany({
        include: {
          dish: { include: { cuisine: true } },
          restaurant: true,
          campus: true,
        },
        orderBy: [{ meetsAllThresholds: "desc" }, { cumulativeProfit: "desc" }],
      }),
      prisma.customerFeedback.findMany(),
      prisma.mcpExecutionRecord.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
      prisma.campus.findMany(),
      prisma.restaurant.findMany({ where: { isPartner: true } }),
    ]);

    const unmetSearches = searchLogs.filter((s) => s.classification !== "AVAILABLE");
    const totalExplicitRequests = campaigns.reduce((s, c) => s + c.explicitRequestCount, 0);
    const totalConfirmed = confirmations.reduce((s, c) => s + c.quantity, 0);
    const fulfilledBatches = batches.filter((b) => b.status === "FULFILLED");
    const fulfilledMeals = fulfilledBatches.reduce((s, b) => s + b.confirmedQuantity, 0);
    const repeatOrders = confirmations.filter((c) => c.isRepeatPurchase).length;

    const totalBatchProfit = fulfilledBatches.reduce((s, b) => s + b.netBatchProfit, 0);
    const totalGrossFoodSales = fulfilledBatches.reduce((s, b) => s + b.grossFoodSales, 0);

    // Group demand clusters by dish
    const clusterMap = new Map<
      string,
      {
        dishName: string;
        cuisine: string;
        campus: string;
        searches: number;
        explicitRequests: number;
        confirmedOrders: number;
        predictedInterest: number;
        status: string;
      }
    >();

    for (const c of campaigns) {
      if (c.scenarioTag === "HISTORICAL") continue;
      const key = `${c.dishId}:${c.campusId}`;
      clusterMap.set(key, {
        dishName: c.dish.canonicalName,
        cuisine: c.dish.cuisine.name,
        campus: c.campus.neighborhood,
        searches: unmetSearches.filter((s) => s.matchedDishId === c.dishId).length,
        explicitRequests: c.explicitRequestCount,
        confirmedOrders: c.confirmedOrderCount,
        predictedInterest: c.predictedInterestCount,
        status: c.status,
      });
    }

    // Demand-to-supply funnel
    const funnel = [
      { stage: "Unmet Searches", value: unmetSearches.length, note: "Simulated + live searches" },
      { stage: "Explicit Requests", value: totalExplicitRequests, note: "Dish requests logged" },
      { stage: "Restaurant Offers", value: quotations.length, note: "Batch quotes submitted" },
      { stage: "Confirmed Orders", value: totalConfirmed, note: "Committed purchases" },
      { stage: "Fulfilled Meals", value: fulfilledMeals, note: "Completed batch meals" },
      { stage: "Repeat Purchases", value: repeatOrders, note: "Returning dish orders" },
    ];

    // Restaurant performance
    const restaurantPerf = restaurants.map((r) => {
      const rBatches = batches.filter((b) => b.restaurantId === r.id);
      const rFulfilled = rBatches.filter((b) => b.status === "FULFILLED");
      const rAttempted = rBatches.filter((b) =>
        ["FULFILLED", "FAILED", "CANCELLED"].includes(b.status)
      );
      return {
        id: r.id,
        name: r.name,
        neighborhood: r.neighborhood,
        rating: r.rating,
        completedBatches: rFulfilled.length,
        fulfilmentRate:
          rAttempted.length > 0 ? Math.round((rFulfilled.length / rAttempted.length) * 100) : 100,
        grossFoodSales: rFulfilled.reduce((s, b) => s + b.grossFoodSales, 0),
        netBatchProfit: rFulfilled.reduce((s, b) => s + b.netBatchProfit, 0),
        mealsServed: rFulfilled.reduce((s, b) => s + b.confirmedQuantity, 0),
      };
    });

    // Incremental vs Substitution measurement (honestly labelled simulated estimate)
    const estimatedIncrementalShare = 0.68;
    const incrementalOrders = Math.round(fulfilledMeals * estimatedIncrementalShare);
    const substitutionOrders = fulfilledMeals - incrementalOrders;

    return NextResponse.json({
      isSimulatedDemo: true,
      kpis: {
        unmetSearches: unmetSearches.length,
        activeCampaigns: campaigns.filter((c) => c.scenarioTag !== "HISTORICAL").length,
        activeQuotes: quotations.filter((q) => ["ACTIVE", "ACCEPTED"].includes(q.status)).length,
        confirmedOrders: totalConfirmed,
        fulfilledBatches: fulfilledBatches.length,
        fulfilledMeals,
        totalGrossFoodSales,
        totalBatchProfit,
        repeatPurchaseRate:
          confirmations.length > 0
            ? Math.round((repeatOrders / confirmations.length) * 100)
            : 0,
        requestToOrderConversion:
          totalExplicitRequests > 0
            ? Math.round((totalConfirmed / totalExplicitRequests) * 100)
            : 0,
        avgRating:
          feedbacks.length > 0
            ? Number((feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length).toFixed(1))
            : 0,
        eligibleMenuAdditions: recommendations.filter((r) => r.meetsAllThresholds).length,
      },
      funnel,
      clusters: Array.from(clusterMap.values()),
      campaigns: campaigns.filter((c) => c.scenarioTag !== "HISTORICAL"),
      restaurantPerf,
      recommendations,
      thresholds: MENU_GRADUATION_THRESHOLDS,
      incrementality: {
        label: "Illustrative pilot measurement framework (simulated split — requires holdout test in live pilot)",
        fulfilledMeals,
        incrementalOrders,
        substitutionOrders,
        incrementalSharePercent: Math.round(estimatedIncrementalShare * 100),
      },
      modelledScenario: {
        campusCatchments: MODELLED_EXPANSION_SCENARIO.campusCatchments,
        batchesPerMonthPerCampus: MODELLED_EXPANSION_SCENARIO.batchesPerMonthPerCampus,
        mealsPerBatch: MODELLED_EXPANSION_SCENARIO.mealsPerBatch,
        pricePerMeal: MODELLED_EXPANSION_SCENARIO.pricePerMeal,
        monthlyOrders: MODELLED_EXPANSION_SCENARIO.monthlyOrders,
        monthlyGrossFoodSales: MODELLED_EXPANSION_SCENARIO.monthlyGrossFoodSales,
        disclaimer: MODELLED_EXPANSION_SCENARIO.disclaimer,
      },
      mcpStatus: getSwiggyMcpRuntimeStatus(),
      mcpRecords,
      campuses,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load operations overview" },
      { status: 500 }
    );
  }
}
