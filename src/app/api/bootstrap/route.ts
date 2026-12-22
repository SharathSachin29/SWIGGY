import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSwiggyMcpRuntimeStatus } from "@/lib/mcp/adapter";

export async function GET() {
  try {
    const [campuses, cuisines, dishes, restaurants] = await Promise.all([
      prisma.campus.findMany({ orderBy: { city: "asc" } }),
      prisma.regionalCuisine.findMany({ orderBy: { name: "asc" } }),
      prisma.dish.findMany({
        include: {
          cuisine: true,
          aliases: true,
          availabilityChecks: {
            include: { matchedRestaurant: true },
            orderBy: { checkedAt: "desc" },
            take: 1,
          },
          campaigns: {
            where: {
              scenarioTag: { not: "HISTORICAL" },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: [{ isFeatured: "desc" }, { canonicalName: "asc" }],
      }),
      prisma.restaurant.findMany({
        orderBy: { rating: "desc" },
        select: {
          id: true,
          name: true,
          campusId: true,
          neighborhood: true,
          rating: true,
          avgDeliveryMinutes: true,
          costForTwo: true,
          kitchenCapacityPerBatch: true,
          cuisineSpecialties: true,
          isPartner: true,
          isDemo: true,
        },
      }),
    ]);

    return NextResponse.json({
      campuses,
      cuisines,
      dishes,
      restaurants,
      mcpStatus: getSwiggyMcpRuntimeStatus(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bootstrap failed" },
      { status: 500 }
    );
  }
}
