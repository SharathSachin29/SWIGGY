import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import { checkRequestCampaignCompatibility } from "@/lib/domain/aggregation";
import { slugify } from "@/lib/utils";
import { syncCampaignTotals } from "@/lib/services/sync";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const campusId = searchParams.get("campusId") || undefined;
    const includeHistorical = searchParams.get("includeHistorical") === "true";
    const session = await getCurrentSession();

    const campaigns = await prisma.demandCampaign.findMany({
      where: {
        ...(campusId ? { campusId } : {}),
        ...(includeHistorical ? {} : { scenarioTag: { not: "HISTORICAL" } }),
      },
      include: {
        dish: { include: { cuisine: true } },
        campus: true,
        quotations: {
          include: { restaurant: true },
          orderBy: { createdAt: "desc" },
        },
        batches: {
          include: { events: { orderBy: { createdAt: "desc" } } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        requests: {
          where: { userId: session.userId },
          take: 1,
        },
        confirmations: {
          where: { userId: session.userId },
          take: 1,
        },
      },
      orderBy: [{ createdAt: "desc" }],
    });

    const enriched = campaigns.map((c) => {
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

      return {
        ...c,
        activeQuote,
        economics,
        userRequest: c.requests[0] ?? null,
        userConfirmation: c.confirmations[0] ?? null,
        activeBatch: c.batches[0] ?? null,
      };
    });

    // Put HERO campaign first for demo clarity
    enriched.sort((a, b) => {
      if (a.scenarioTag === "HERO" && b.scenarioTag !== "HERO") return -1;
      if (b.scenarioTag === "HERO" && a.scenarioTag !== "HERO") return 1;
      return 0;
    });

    return NextResponse.json({ campaigns: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load campaigns" },
      { status: 500 }
    );
  }
}

const CreateOrJoinRequestSchema = z.object({
  dishId: z.string().min(1),
  campusId: z.string().min(1),
  campaignId: z.string().optional(),
  quantity: z.number().int().min(1).max(10),
  maxPrice: z.number().int().min(50).max(1000),
  preferredDate: z.string().min(8),
  preferredWindow: z.string().min(3),
  dietaryRequirement: z.enum(["VEG", "NON_VEG", "EGGETARIAN"]),
  prepNotes: z.string().max(300).optional(),
  forceNewCampaign: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    const body = await req.json();
    const parsed = CreateOrJoinRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const [dish, campus] = await Promise.all([
      prisma.dish.findUnique({ where: { id: input.dishId } }),
      prisma.campus.findUnique({ where: { id: input.campusId } }),
    ]);

    if (!dish || !campus) {
      return NextResponse.json({ error: "Dish or campus not found." }, { status: 404 });
    }

    // Reject contradictory dietary request (e.g. VEG student requesting NON_VEG dish)
    if (input.dietaryRequirement === "VEG" && dish.dietaryType === "NON_VEG") {
      return NextResponse.json(
        {
          error: `Dietary conflict: ${dish.canonicalName} is classified as NON_VEG, which contradicts your VEG requirement.`,
        },
        { status: 400 }
      );
    }

    // Look for compatible existing active campaigns
    const candidateCampaigns = await prisma.demandCampaign.findMany({
      where: {
        dishId: dish.id,
        campusId: campus.id,
        status: {
          in: ["REQUESTED", "DEMAND_COLLECTED", "QUOTATION_RECEIVED", "CONFIRMATION_OPEN", "THRESHOLD_REACHED"],
        },
      },
      include: {
        quotations: {
          where: { status: { in: ["ACTIVE", "ACCEPTED"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { confirmedOrderCount: "desc" },
    });

    let targetCampaign = input.campaignId
      ? candidateCampaigns.find((c) => c.id === input.campaignId) ?? null
      : null;

    if (targetCampaign) {
      const check = checkRequestCampaignCompatibility({
        requestDishId: dish.id,
        requestCampusId: campus.id,
        requestMaxPrice: input.maxPrice,
        requestDate: input.preferredDate,
        requestWindow: input.preferredWindow,
        requestDietary: input.dietaryRequirement,
        campaignDishId: targetCampaign.dishId,
        campaignCampusId: targetCampaign.campusId,
        campaignMinBudget: targetCampaign.minCompatibleBudget,
        campaignMaxBudget: targetCampaign.maxCompatibleBudget,
        campaignDate: targetCampaign.targetWindowDate,
        campaignWindowLabel: targetCampaign.targetWindowLabel,
        campaignDietary: targetCampaign.dietaryRequirement,
        quotedSellingPrice: targetCampaign.quotations[0]?.sellingPrice ?? null,
      });

      if (!check.compatible) {
        return NextResponse.json(
          {
            error: `Cannot join this campaign due to incompatibility: ${check.blockers.join("; ")}`,
            blockers: check.blockers,
          },
          { status: 409 }
        );
      }
    } else if (!input.forceNewCampaign) {
      // Auto-match a compatible existing campaign instead of fragmenting demand
      for (const camp of candidateCampaigns) {
        const check = checkRequestCampaignCompatibility({
          requestDishId: dish.id,
          requestCampusId: campus.id,
          requestMaxPrice: input.maxPrice,
          requestDate: input.preferredDate,
          requestWindow: input.preferredWindow,
          requestDietary: input.dietaryRequirement,
          campaignDishId: camp.dishId,
          campaignCampusId: camp.campusId,
          campaignMinBudget: camp.minCompatibleBudget,
          campaignMaxBudget: camp.maxCompatibleBudget,
          campaignDate: camp.targetWindowDate,
          campaignWindowLabel: camp.targetWindowLabel,
          campaignDietary: camp.dietaryRequirement,
          quotedSellingPrice: camp.quotations[0]?.sellingPrice ?? null,
        });
        if (check.compatible) {
          targetCampaign = camp;
          break;
        }
      }
    }

    let action: "JOINED" | "CREATED" = "JOINED";

    if (!targetCampaign) {
      action = "CREATED";
      targetCampaign = await prisma.demandCampaign.create({
        data: {
          slug: `${slugify(dish.canonicalName)}-${slugify(campus.city)}-${Date.now().toString(36)}`,
          dishId: dish.id,
          campusId: campus.id,
          title: `${dish.canonicalName} Batch — ${campus.neighborhood}`,
          status: "REQUESTED",
          targetWindowDate: input.preferredDate,
          targetWindowLabel: input.preferredWindow,
          minCompatibleBudget: Math.max(60, input.maxPrice - 15),
          maxCompatibleBudget: input.maxPrice + 15,
          dietaryRequirement: dish.dietaryType,
          predictedInterestCount: 0,
          explicitRequestCount: 0,
          confirmedOrderCount: 0,
          isSimulated: false,
          scenarioTag: "STANDARD",
        },
        include: { quotations: true },
      });
    }

    // Prevent duplicate active requests by same user in the same campaign
    const existingReq = await prisma.dishRequest.findFirst({
      where: {
        campaignId: targetCampaign.id,
        userId: session.userId,
        status: { in: ["ACTIVE", "CONFIRMED"] },
      },
    });

    if (existingReq) {
      return NextResponse.json({
        action: "ALREADY_JOINED",
        campaign: targetCampaign,
        request: existingReq,
        message: "You already have an active request in this campaign.",
      });
    }

    const createdRequest = await prisma.dishRequest.create({
      data: {
        campaignId: targetCampaign.id,
        userId: session.userId,
        dishId: dish.id,
        campusId: campus.id,
        quantity: input.quantity,
        maxPrice: input.maxPrice,
        preferredDate: input.preferredDate,
        preferredWindow: input.preferredWindow,
        dietaryRequirement: input.dietaryRequirement,
        prepNotes: input.prepNotes?.trim() || null,
        status: "ACTIVE",
        isSimulated: false,
      },
    });

    const synced = await syncCampaignTotals(targetCampaign.id);

    // Promote from REQUESTED -> DEMAND_COLLECTED when explicit requests reach 6+
    if (synced && synced.status === "REQUESTED" && synced.explicitRequestCount >= 6) {
      await prisma.demandCampaign.update({
        where: { id: synced.id },
        data: { status: "DEMAND_COLLECTED" },
      });
    }

    return NextResponse.json(
      {
        action,
        campaignId: targetCampaign.id,
        campaign: synced,
        request: createdRequest,
        message:
          action === "JOINED"
            ? `Joined existing compatible campaign for ${dish.canonicalName}.`
            : `Created a new demand campaign for ${dish.canonicalName}.`,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit dish request" },
      { status: 500 }
    );
  }
}
