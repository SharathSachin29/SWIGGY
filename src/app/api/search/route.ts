import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import {
  classifyMenuAvailability,
  matchQueryToCanonicalDish,
  normalizeDishName,
} from "@/lib/domain/matching";
import { mcpGetRestaurantMenu, mcpSearchMenu, mcpSearchRestaurants } from "@/lib/mcp/adapter";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = (searchParams.get("q") || "").trim();
    let campusId = searchParams.get("campusId") || "";

    const session = await getCurrentSession();

    if (!campusId) {
      const profile = await prisma.studentProfile.findUnique({
        where: { userId: session.userId },
        select: { campusId: true },
      });
      if (profile?.campusId) {
        campusId = profile.campusId;
      } else {
        const defaultCampus =
          (await prisma.campus.findUnique({ where: { slug: "chennai-adyar-campus" } })) ??
          (await prisma.campus.findFirst({ orderBy: { city: "desc" } }));
        campusId = defaultCampus?.id || "";
      }
    }

    const campus = await prisma.campus.findUnique({ where: { id: campusId } });
    if (!campus) {
      return NextResponse.json({ error: "Campus not found." }, { status: 404 });
    }

    if (!query) {
      return NextResponse.json({ error: "Search query `q` is required." }, { status: 400 });
    }

    const catalog = await prisma.dish.findMany({
      include: { aliases: true, cuisine: true },
    });

    const matchResult = matchQueryToCanonicalDish(
      query,
      catalog.map((d) => ({
        id: d.id,
        canonicalName: d.canonicalName,
        aliases: d.aliases.map((a) => a.alias),
      }))
    );

    const matchedDish = matchResult.dish
      ? catalog.find((d) => d.id === matchResult.dish!.id) ?? null
      : null;

    const searchQueries = matchedDish
      ? Array.from(
          new Set([
            query,
            matchedDish.canonicalName,
            ...matchedDish.aliases.slice(0, 2).map((a) => a.alias),
          ])
        ).slice(0, 3)
      : [query];

    const restaurantsRes = await mcpSearchRestaurants({
      campusId: campus.id,
      latitude: campus.latitude,
      longitude: campus.longitude,
      dishId: matchedDish?.id,
    });

    const collected = new Map<
      string,
      { restaurantId: string; restaurantName: string; dishName: string; price: number; inStock: boolean }
    >();
    const mcpCalls = [
      {
        toolName: restaurantsRes.toolName,
        mode: restaurantsRes.mode,
        status: restaurantsRes.responseStatus,
        outcome: restaurantsRes.outcomeSummary,
        durationMs: restaurantsRes.durationMs,
      },
    ];

    let hadError =
      restaurantsRes.responseStatus === "ERROR" ||
      restaurantsRes.responseStatus === "TIMEOUT";

    for (const q of searchQueries) {
      const res = await mcpSearchMenu({
        campusId: campus.id,
        query: q,
        latitude: campus.latitude,
        longitude: campus.longitude,
        dishId: matchedDish?.id,
      });
      mcpCalls.push({
        toolName: res.toolName,
        mode: res.mode,
        status: res.responseStatus,
        outcome: res.outcomeSummary,
        durationMs: res.durationMs,
      });
      if (res.responseStatus === "ERROR" || res.responseStatus === "TIMEOUT") {
        hadError = true;
      }
      for (const item of res.data) {
        collected.set(`${item.restaurantId}:${item.dishName}`, {
          restaurantId: item.restaurantId,
          restaurantName: item.restaurantName,
          dishName: item.dishName,
          price: item.price,
          inStock: item.inStock,
        });
      }
    }

    // Check top nearby menus for thoroughness
    const checkedRestaurants = new Set<string>();
    for (const r of restaurantsRes.data.slice(0, 4)) {
      checkedRestaurants.add(r.id);
      const menuRes = await mcpGetRestaurantMenu({
        restaurantId: r.id,
        campusId: campus.id,
        latitude: campus.latitude,
        longitude: campus.longitude,
        dishId: matchedDish?.id,
        skipLog: true,
      });
      for (const item of menuRes.data) {
        collected.set(`${item.restaurantId}:${item.dishName}`, {
          restaurantId: item.restaurantId,
          restaurantName: item.restaurantName,
          dishName: item.dishName,
          price: item.price,
          inStock: item.inStock,
        });
      }
    }

    const classification = classifyMenuAvailability({
      canonicalName: matchedDish?.canonicalName ?? query,
      aliases: matchedDish ? matchedDish.aliases.map((a) => a.alias) : [],
      menuItems: Array.from(collected.values()),
      queriesExecuted: Math.max(searchQueries.length, matchedDish ? 2 : 1),
      restaurantsChecked: checkedRestaurants.size,
      hadAdapterError: hadError,
    });

    const sourceMode = restaurantsRes.mode;

    // Persist check & unmet search log
    if (matchedDish) {
      await prisma.menuAvailabilityCheck.create({
        data: {
          dishId: matchedDish.id,
          campusId: campus.id,
          searchQuery: query,
          status: classification.status,
          matchedRestaurantId: classification.matchedItem?.restaurantId ?? null,
          matchedItemName: classification.matchedItem?.dishName ?? null,
          matchedPrice: classification.matchedItem?.price ?? null,
          confidenceScore: classification.confidenceScore,
          evidenceJson: JSON.stringify({
            queriesExecuted: searchQueries,
            restaurantsChecked: checkedRestaurants.size,
            totalMenuItemsInspected: collected.size,
            reason: classification.reason,
            partialMatches: classification.partialMatches,
            sourceMode,
          }),
          searchScopeLabel: `${campus.searchRadiusKm} km around ${campus.name}`,
          sourceMode,
        },
      });
    }

    await prisma.unmetSearchLog.create({
      data: {
        userId: session.userId,
        campusId: campus.id,
        query,
        normalizedQuery: normalizeDishName(query),
        matchedDishId: matchedDish?.id ?? null,
        classification: classification.status,
        sourceMode,
      },
    });

    // Find active compatible campaign if any
    const existingCampaign = matchedDish
      ? await prisma.demandCampaign.findFirst({
          where: {
            dishId: matchedDish.id,
            campusId: campus.id,
            scenarioTag: { not: "HISTORICAL" },
          },
          include: {
            quotations: {
              where: { status: { in: ["ACTIVE", "ACCEPTED"] } },
              include: { restaurant: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : null;

    return NextResponse.json({
      query,
      campus,
      matchedDish,
      matchConfidence: matchResult.confidence,
      matchedTerm: matchResult.matchedTerm,
      classification,
      searchScopeLabel: `${campus.searchRadiusKm} km around ${campus.name}`,
      queriesExecuted: searchQueries,
      restaurantsChecked: checkedRestaurants.size,
      totalMenuItemsInspected: collected.size,
      sourceMode,
      mcpCalls,
      existingCampaign,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Search failed" },
      { status: 500 }
    );
  }
}
