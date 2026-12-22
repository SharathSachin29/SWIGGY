import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { calculateBatchEconomics } from "@/lib/domain/economics";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getCurrentSession();

    const campaign = await prisma.demandCampaign.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
      },
      include: {
        dish: {
          include: {
            cuisine: true,
            aliases: true,
          },
        },
        campus: true,
        requests: {
          include: { user: { select: { id: true, name: true, isDemo: true } } },
          orderBy: { createdAt: "desc" },
        },
        quotations: {
          include: { restaurant: true },
          orderBy: { createdAt: "desc" },
        },
        confirmations: {
          include: { user: { select: { id: true, name: true, isDemo: true } } },
          orderBy: { confirmedAt: "desc" },
        },
        batches: {
          include: {
            restaurant: true,
            events: { orderBy: { createdAt: "desc" } },
            feedbacks: {
              include: { user: { select: { id: true, name: true } } },
              orderBy: { createdAt: "desc" },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        feedbacks: {
          include: { user: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    const [availabilityCheck, studentProfile, menuRecommendation] = await Promise.all([
      prisma.menuAvailabilityCheck.findFirst({
        where: { dishId: campaign.dishId, campusId: campaign.campusId },
        include: { matchedRestaurant: true },
        orderBy: { checkedAt: "desc" },
      }),
      prisma.studentProfile.findUnique({
        where: { userId: session.userId },
      }),
      prisma.menuRecommendation.findFirst({
        where: { dishId: campaign.dishId, campusId: campaign.campusId },
        include: { restaurant: true },
      }),
    ]);

    const activeQuote =
      campaign.quotations.find((q) => ["ACTIVE", "ACCEPTED"].includes(q.status)) ??
      campaign.quotations[0] ??
      null;

    const economics = activeQuote
      ? calculateBatchEconomics({
          sellingPrice: activeQuote.sellingPrice,
          variableCost: activeQuote.variableCost,
          setupCost: activeQuote.setupCost,
          confirmedQuantity: campaign.confirmedOrderCount,
          minOrderQuantityOverride: activeQuote.minOrderQuantity,
        })
      : null;

    const userRequest = campaign.requests.find((r) => r.userId === session.userId) ?? null;
    const userConfirmation =
      campaign.confirmations.find((c) => c.userId === session.userId && c.status !== "CANCELLED") ??
      null;
    const activeBatch = campaign.batches[0] ?? null;
    const userFeedback = activeBatch
      ? activeBatch.feedbacks.find((f) => f.userId === session.userId) ?? null
      : null;

    return NextResponse.json({
      campaign,
      activeQuote,
      economics,
      availabilityCheck,
      menuRecommendation,
      userRequest,
      userConfirmation,
      activeBatch,
      userFeedback,
      studentBudget: studentProfile?.budgetPerMeal ?? 150,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load campaign" },
      { status: 500 }
    );
  }
}
