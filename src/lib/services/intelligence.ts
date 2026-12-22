import { prisma } from "@/lib/prisma";
import { classifyMenuAvailability, type MenuCandidateItem } from "@/lib/domain/matching";
import { mcpGetRestaurantMenu, mcpSearchMenu, mcpSearchRestaurants } from "@/lib/mcp/adapter";

/**
 * Runs the Regional Food Intelligence Engine for a canonical dish + campus.
 * Executes multiple normalized/alias searches via the Swiggy MCP adapter and checks
 * nearby restaurant menus so we never claim "unavailable" from a single empty query.
 */
export async function checkAndRecordDishAvailability(params: {
  dishId: string;
  campusId: string;
  customQuery?: string;
  forceFresh?: boolean;
}) {
  const [dish, campus] = await Promise.all([
    prisma.dish.findUnique({
      where: { id: params.dishId },
      include: { aliases: true, cuisine: true },
    }),
    prisma.campus.findUnique({ where: { id: params.campusId } }),
  ]);

  if (!dish || !campus) {
    throw new Error("Dish or campus not found.");
  }

  if (!params.forceFresh) {
    const existing = await prisma.menuAvailabilityCheck.findFirst({
      where: { dishId: dish.id, campusId: campus.id },
      include: { matchedRestaurant: true },
      orderBy: { checkedAt: "desc" },
    });
    if (existing) {
      return existing;
    }
  }

  const aliases = dish.aliases.map((a) => a.alias);
  const queryList = Array.from(
    new Set([params.customQuery || dish.canonicalName, dish.canonicalName, ...aliases.slice(0, 2)])
  ).slice(0, 3);

  const collectedItems = new Map<string, MenuCandidateItem>();
  let hadError = false;
  let sourceMode: "LIVE_MCP" | "SIMULATION" = "SIMULATION";

  // Step 1: Discover nearby restaurants via MCP adapter
  const restaurantRes = await mcpSearchRestaurants({
    campusId: campus.id,
    latitude: campus.latitude,
    longitude: campus.longitude,
    dishId: dish.id,
  });
  sourceMode = restaurantRes.mode;
  if (restaurantRes.responseStatus === "ERROR" || restaurantRes.responseStatus === "TIMEOUT") {
    hadError = true;
  }

  // Step 2: Run canonical + alias menu searches
  for (const q of queryList) {
    const menuRes = await mcpSearchMenu({
      campusId: campus.id,
      query: q,
      latitude: campus.latitude,
      longitude: campus.longitude,
      dishId: dish.id,
    });
    sourceMode = menuRes.mode;
    if (menuRes.responseStatus === "ERROR" || menuRes.responseStatus === "TIMEOUT") {
      hadError = true;
    }
    for (const item of menuRes.data) {
      collectedItems.set(`${item.restaurantId}:${item.dishName}`, {
        restaurantId: item.restaurantId,
        restaurantName: item.restaurantName,
        dishName: item.dishName,
        price: item.price,
        inStock: item.inStock,
      });
    }
  }

  // Step 3: Sample top nearby restaurant menus to verify regional cuisine absence
  const checkedRestaurantIds = new Set<string>();
  for (const r of restaurantRes.data.slice(0, 4)) {
    checkedRestaurantIds.add(r.id);
    const fullMenu = await mcpGetRestaurantMenu({
      restaurantId: r.id,
      campusId: campus.id,
      latitude: campus.latitude,
      longitude: campus.longitude,
      dishId: dish.id,
      skipLog: true,
    });
    for (const item of fullMenu.data) {
      collectedItems.set(`${item.restaurantId}:${item.dishName}`, {
        restaurantId: item.restaurantId,
        restaurantName: item.restaurantName,
        dishName: item.dishName,
        price: item.price,
        inStock: item.inStock,
      });
    }
  }

  const classification = classifyMenuAvailability({
    canonicalName: dish.canonicalName,
    aliases,
    menuItems: Array.from(collectedItems.values()),
    queriesExecuted: queryList.length,
    restaurantsChecked: checkedRestaurantIds.size,
    hadAdapterError: hadError,
  });

  const searchScopeLabel = `${campus.searchRadiusKm} km around ${campus.name} (${campus.neighborhood}, ${campus.city})`;

  const evidence = {
    queriesExecuted: queryList,
    restaurantsChecked: checkedRestaurantIds.size,
    totalMenuItemsInspected: collectedItems.size,
    reason: classification.reason,
    partialMatches: classification.partialMatches.map((m) => ({
      restaurantName: m.restaurantName,
      dishName: m.dishName,
      price: m.price,
      score: m.score,
    })),
    sourceMode,
  };

  const saved = await prisma.menuAvailabilityCheck.create({
    data: {
      dishId: dish.id,
      campusId: campus.id,
      searchQuery: params.customQuery || dish.canonicalName,
      status: classification.status,
      matchedRestaurantId: classification.matchedItem?.restaurantId ?? null,
      matchedItemName: classification.matchedItem?.dishName ?? null,
      matchedPrice: classification.matchedItem?.price ?? null,
      confidenceScore: classification.confidenceScore,
      evidenceJson: JSON.stringify(evidence),
      searchScopeLabel,
      sourceMode,
    },
    include: { matchedRestaurant: true },
  });

  return saved;
}
