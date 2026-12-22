import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { assertValidTransition, validateBatchLaunch } from "@/lib/domain/lifecycle";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import type { CampaignStatus } from "@/lib/domain/constants";
import { recomputeMenuRecommendation } from "@/lib/services/sync";

const BatchActionSchema = z.object({
  action: z.enum([
    "ACCEPT_BATCH",
    "START_PREPARING",
    "OUT_FOR_DELIVERY",
    "MARK_FULFILLED",
    "REJECT_BATCH",
    "CANCEL_AFTER_ACCEPT",
    "MARK_FAILED",
  ]),
  note: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: campaignId } = await context.params;
    const session = await getCurrentSession();

    if (session.role !== "RESTAURANT" && session.role !== "OPERATIONS") {
      return NextResponse.json(
        {
          error:
            "Role check: Switch to Restaurant Partner or Operations account to manage batch production.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = BatchActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid batch action." }, { status: 400 });
    }

    const campaign = await prisma.demandCampaign.findUnique({
      where: { id: campaignId },
      include: {
        quotations: {
          where: { status: { in: ["ACTIVE", "ACCEPTED"] } },
          include: { restaurant: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        batches: { orderBy: { createdAt: "desc" }, take: 1 },
        confirmations: { where: { status: { in: ["CONFIRMED", "FULFILLED"] } } },
      },
    });

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    const quote = campaign.quotations[0];
    if (!quote) {
      return NextResponse.json({ error: "No active quotation on campaign." }, { status: 409 });
    }

    const confirmedQty = campaign.confirmations.reduce((s, c) => s + c.quantity, 0);
    const econ = calculateBatchEconomics({
      sellingPrice: quote.sellingPrice,
      variableCost: quote.variableCost,
      setupCost: quote.setupCost,
      confirmedQuantity: confirmedQty,
      minOrderQuantityOverride: quote.minOrderQuantity,
    });

    const currentStatus = campaign.status as CampaignStatus;
    const existingBatch = campaign.batches[0] ?? null;
    const actorName = quote.restaurant.name;

    if (parsed.data.action === "ACCEPT_BATCH") {
      const launchCheck = validateBatchLaunch({
        confirmedQuantity: confirmedQty,
        minOrderQuantity: quote.minOrderQuantity,
        contributionPerMeal: quote.contributionPerMeal,
      });
      if (!launchCheck.allowed) {
        return NextResponse.json({ error: launchCheck.error }, { status: 409 });
      }
      if (quote.expiresAt.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: "Cannot accept an expired quotation." },
          { status: 409 }
        );
      }

      assertValidTransition(currentStatus, "RESTAURANT_ACCEPTED");

      const batchCount = await prisma.productionBatch.count({
        where: {
          restaurantId: quote.restaurantId,
          campaign: { dishId: campaign.dishId, campusId: campaign.campusId },
        },
      });

      const batch = await prisma.$transaction(async (tx) => {
        await tx.restaurantQuotation.update({
          where: { id: quote.id },
          data: { status: "ACCEPTED" },
        });
        const created = await tx.productionBatch.create({
          data: {
            campaignId: campaign.id,
            quotationId: quote.id,
            restaurantId: quote.restaurantId,
            batchNumber: batchCount + 1,
            confirmedQuantity: confirmedQty,
            sellingPrice: quote.sellingPrice,
            variableCost: quote.variableCost,
            setupCost: quote.setupCost,
            grossFoodSales: econ.grossFoodSales,
            totalVariableCost: econ.totalVariableCost,
            netBatchProfit: econ.batchProfit,
            status: "ACCEPTED",
            isSimulated: true,
          },
        });
        await tx.fulfilmentEvent.create({
          data: {
            batchId: created.id,
            status: "ACCEPTED",
            note:
              parsed.data.note ||
              `Batch accepted at ${confirmedQty} confirmed meals (Gross ₹${econ.grossFoodSales}, Net profit ₹${econ.batchProfit}).`,
            actorRole: session.role,
            actorName,
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: { status: "RESTAURANT_ACCEPTED", confirmedOrderCount: confirmedQty },
        });
        return created;
      });

      return NextResponse.json({ batch, campaignStatus: "RESTAURANT_ACCEPTED", economics: econ });
    }

    if (parsed.data.action === "REJECT_BATCH") {
      assertValidTransition(currentStatus, "RESTAURANT_REJECTED");
      await prisma.$transaction(async (tx) => {
        await tx.restaurantQuotation.update({
          where: { id: quote.id },
          data: {
            status: "REJECTED",
            rejectionReason: parsed.data.note || "Declined by restaurant partner.",
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: {
            status: "RESTAURANT_REJECTED",
            failureReason: parsed.data.note || "Restaurant partner declined this batch.",
            failureExplanation:
              "All student confirmations were released with zero simulated charges. Operations can match an alternate partner.",
          },
        });
      });
      return NextResponse.json({ campaignStatus: "RESTAURANT_REJECTED" });
    }

    if (!existingBatch) {
      return NextResponse.json(
        { error: "Batch has not been accepted yet." },
        { status: 409 }
      );
    }

    if (parsed.data.action === "START_PREPARING") {
      assertValidTransition(currentStatus, "PREPARING");
      await prisma.$transaction(async (tx) => {
        await tx.productionBatch.update({
          where: { id: existingBatch.id },
          data: { status: "PREPARING", startedAt: new Date() },
        });
        await tx.fulfilmentEvent.create({
          data: {
            batchId: existingBatch.id,
            status: "PREPARING",
            note:
              parsed.data.note ||
              "Fresh regional ingredients prepped. Cooking started in partner kitchen.",
            actorRole: session.role,
            actorName,
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: { status: "PREPARING" },
        });
      });
      return NextResponse.json({ campaignStatus: "PREPARING" });
    }

    if (parsed.data.action === "OUT_FOR_DELIVERY") {
      assertValidTransition(currentStatus, "OUT_FOR_DELIVERY");
      await prisma.$transaction(async (tx) => {
        await tx.productionBatch.update({
          where: { id: existingBatch.id },
          data: { status: "OUT_FOR_DELIVERY", outForDeliveryAt: new Date() },
        });
        await tx.fulfilmentEvent.create({
          data: {
            batchId: existingBatch.id,
            status: "OUT_FOR_DELIVERY",
            note:
              parsed.data.note ||
              "Meals packed in insulated crates and dispatched to campus hostel drop points (simulated).",
            actorRole: session.role,
            actorName,
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: { status: "OUT_FOR_DELIVERY" },
        });
      });
      return NextResponse.json({ campaignStatus: "OUT_FOR_DELIVERY" });
    }

    if (parsed.data.action === "MARK_FULFILLED") {
      assertValidTransition(currentStatus, "FULFILLED");
      await prisma.$transaction(async (tx) => {
        await tx.productionBatch.update({
          where: { id: existingBatch.id },
          data: { status: "FULFILLED", fulfilledAt: new Date() },
        });
        await tx.orderConfirmation.updateMany({
          where: { campaignId: campaign.id, status: "CONFIRMED" },
          data: { status: "FULFILLED" },
        });
        await tx.fulfilmentEvent.create({
          data: {
            batchId: existingBatch.id,
            status: "FULFILLED",
            note:
              parsed.data.note ||
              `All ${existingBatch.confirmedQuantity} meals delivered at campus gate. Feedback & repeat intent now open.`,
            actorRole: session.role,
            actorName,
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: { status: "FULFILLED" },
        });
      });

      const recommendation = await recomputeMenuRecommendation({
        dishId: campaign.dishId,
        restaurantId: existingBatch.restaurantId,
        campusId: campaign.campusId,
      });

      return NextResponse.json({
        campaignStatus: "FULFILLED",
        menuRecommendation: recommendation,
      });
    }

    if (parsed.data.action === "CANCEL_AFTER_ACCEPT") {
      assertValidTransition(currentStatus, "RESTAURANT_CANCELLED");
      await prisma.$transaction(async (tx) => {
        await tx.productionBatch.update({
          where: { id: existingBatch.id },
          data: { status: "CANCELLED" },
        });
        await tx.orderConfirmation.updateMany({
          where: { campaignId: campaign.id, status: "CONFIRMED" },
          data: { status: "CANCELLED", cancelReason: "Cancelled by partner kitchen." },
        });
        await tx.fulfilmentEvent.create({
          data: {
            batchId: existingBatch.id,
            status: "CANCELLED",
            note: parsed.data.note || "Partner cancelled due to ingredient shortage.",
            actorRole: session.role,
            actorName,
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: {
            status: "RESTAURANT_CANCELLED",
            failureReason: parsed.data.note || "Restaurant cancelled after acceptance.",
            failureExplanation:
              "All student simulated orders were immediately cancelled with ₹0 charged.",
          },
        });
      });

      await recomputeMenuRecommendation({
        dishId: campaign.dishId,
        restaurantId: existingBatch.restaurantId,
        campusId: campaign.campusId,
      });

      return NextResponse.json({ campaignStatus: "RESTAURANT_CANCELLED" });
    }

    if (parsed.data.action === "MARK_FAILED") {
      assertValidTransition(currentStatus, "FAILED_FULFILMENT");
      await prisma.$transaction(async (tx) => {
        await tx.productionBatch.update({
          where: { id: existingBatch.id },
          data: { status: "FAILED" },
        });
        await tx.orderConfirmation.updateMany({
          where: { campaignId: campaign.id, status: "CONFIRMED" },
          data: { status: "FAILED_FULFILMENT" },
        });
        await tx.fulfilmentEvent.create({
          data: {
            batchId: existingBatch.id,
            status: "FAILED",
            note: parsed.data.note || "Delivery window missed; fulfilment marked failed.",
            actorRole: session.role,
            actorName,
          },
        });
        await tx.demandCampaign.update({
          where: { id: campaign.id },
          data: {
            status: "FAILED_FULFILMENT",
            failureReason: parsed.data.note || "Fulfilment could not be completed.",
            failureExplanation:
              "Excluded from positive permanent menu metrics; fulfilment reliability decreased.",
          },
        });
      });

      await recomputeMenuRecommendation({
        dishId: campaign.dishId,
        restaurantId: existingBatch.restaurantId,
        campusId: campaign.campusId,
      });

      return NextResponse.json({ campaignStatus: "FAILED_FULFILMENT" });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Batch update failed" },
      { status: 409 }
    );
  }
}
