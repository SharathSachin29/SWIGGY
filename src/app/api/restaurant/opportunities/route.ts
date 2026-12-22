import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import { computeExplainableMatchScore } from "@/lib/domain/aggregation";

export async function GET() {
  try {
    const [campaigns, restaurants, recommendations, batches] = await Promise.all([
      prisma.demandCampaign.findMany({
        where: { scenarioTag: { not: "HISTORICAL" } },
        include: {
          dish: { include: { cuisine: true } },
          campus: true,
          quotations: {
            include: { restaurant: true },
            orderBy: { createdAt: "desc" },
          },
          requests: { where: { status: { in: ["ACTIVE", "CONFIRMED"] } } },
          confirmations: { where: { status: { in: ["CONFIRMED", "FULFILLED"] } } },
          batches: {
            include: { events: { orderBy: { createdAt: "desc" } } },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: { explicitRequestCount: "desc" },
      }),
      prisma.restaurant.findMany({ where: { isPartner: true }, orderBy: { rating: "desc" } }),
      prisma.menuRecommendation.findMany({
        include: {
          dish: { include: { cuisine: true } },
          restaurant: true,
          campus: true,
        },
        orderBy: [{ meetsAllThresholds: "desc" }, { completedBatches: "desc" }],
      }),
      prisma.productionBatch.findMany({
        include: {
          campaign: { include: { dish: true, campus: true } },
          restaurant: true,
        },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
    ]);

    const opportunities = campaigns.map((c) => {
      const activeQuote =
        c.quotations.find((q) => ["ACTIVE", "ACCEPTED"].includes(q.status)) ??
        c.quotations[0] ??
        null;
      const economics = activeQuote
        ? calculateBatchEconomics({
            sellingPrice: activeQuote.sellingPrice,
            variableCost: activeQuote.variableCost,
            setupCost: activeQuote.setupCost,
            confirmedQuantity: c.confirmedOrderCount,
            minOrderQuantityOverride: activeQuote.minOrderQuantity,
          })
        : null;

      const avgBudget =
        c.requests.length > 0
          ? Math.round(c.requests.reduce((s, r) => s + r.maxPrice, 0) / c.requests.length)
          : Math.round((c.minCompatibleBudget + c.maxCompatibleBudget) / 2);

      const estPrice =
        activeQuote?.sellingPrice ?? Math.round((c.dish.estimatedPriceMin + c.dish.estimatedPriceMax) / 2);

      const matchScore = computeExplainableMatchScore({
        explicitRequests: c.explicitRequestCount,
        targetBreakEven: activeQuote?.minOrderQuantity ?? 20,
        avgStudentBudget: avgBudget,
        estimatedOrQuotedPrice: estPrice,
        windowMatchRatio: 0.9,
        restaurantCuisineFit: c.dish.cuisine.slug === "assamese" || c.dish.cuisine.slug === "bengali" ? 0.94 : 0.78,
        restaurantRating: activeQuote?.restaurant.rating ?? 4.5,
      });

      return {
        ...c,
        activeQuote,
        economics,
        avgStudentBudget: avgBudget,
        matchScore,
        activeBatch: c.batches[0] ?? null,
      };
    });

    opportunities.sort((a, b) => {
      if (a.scenarioTag === "HERO" && b.scenarioTag !== "HERO") return -1;
      if (b.scenarioTag === "HERO" && a.scenarioTag !== "HERO") return 1;
      return b.matchScore.totalScore - a.matchScore.totalScore;
    });

    const totalBatchProfit = batches
      .filter((b) => b.status === "FULFILLED")
      .reduce((s, b) => s + b.netBatchProfit, 0);
    const totalBatchSales = batches
      .filter((b) => b.status === "FULFILLED")
      .reduce((s, b) => s + b.grossFoodSales, 0);

    return NextResponse.json({
      opportunities,
      restaurants,
      recommendations,
      batches,
      summary: {
        activeOpportunities: opportunities.filter(
          (o) => !["INSUFFICIENT_DEMAND", "MENU_ELIGIBLE"].includes(o.status)
        ).length,
        totalBatchProfit,
        totalBatchSales,
        eligibleForMenu: recommendations.filter((r) => r.meetsAllThresholds).length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load restaurant data" },
      { status: 500 }
    );
  }
}
