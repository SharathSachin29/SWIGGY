import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { validateOrderConfirmation } from "@/lib/domain/lifecycle";
import type { CampaignStatus } from "@/lib/domain/constants";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import { syncCampaignTotals } from "@/lib/services/sync";

const ConfirmSchema = z.object({
  quantity: z.number().int().min(1).max(6).default(1),
  maxBudget: z.number().int().min(50).max(1000).optional(),
  quotationId: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: campaignId } = await context.params;
    const session = await getCurrentSession();
    const body = await req.json().catch(() => ({}));
    const parsed = ConfirmSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.demandCampaign.findUnique({
        where: { id: campaignId },
        include: {
          quotations: {
            where: { status: { in: ["ACTIVE", "ACCEPTED"] } },
            orderBy: { createdAt: "desc" },
          },
          confirmations: {
            where: { status: { in: ["CONFIRMED", "FULFILLED"] } },
          },
        },
      });

      if (!campaign) {
        return { error: "Campaign not found.", status: 404 as const };
      }

      const quote = parsed.data.quotationId
        ? campaign.quotations.find((q) => q.id === parsed.data.quotationId)
        : campaign.quotations[0];

      if (!quote) {
        return { error: "No active restaurant quotation available.", status: 409 as const };
      }

      const profile = await tx.studentProfile.findUnique({
        where: { userId: session.userId },
      });

      const existingConfirmation = await tx.orderConfirmation.findUnique({
        where: {
          campaignId_userId: { campaignId: campaign.id, userId: session.userId },
        },
      });

      const existingConfirmedActive =
        existingConfirmation && existingConfirmation.status !== "CANCELLED";

      const currentConfirmedQty = campaign.confirmations.reduce((s, c) => s + c.quantity, 0);
      const effectiveBudget =
        parsed.data.maxBudget ?? profile?.budgetPerMeal ?? campaign.maxCompatibleBudget;

      const guard = validateOrderConfirmation({
        campaignStatus: campaign.status as CampaignStatus,
        quoteStatus: quote.status,
        quoteExpiresAt: quote.expiresAt,
        quantity: parsed.data.quantity,
        existingUserConfirmation: Boolean(existingConfirmedActive),
        currentConfirmedQty,
        maxBatchCapacity: quote.maxBatchCapacity,
        studentMaxBudget: effectiveBudget,
        quotedSellingPrice: quote.sellingPrice,
      });

      if (!guard.allowed) {
        return { error: guard.error || "Confirmation rejected.", status: 409 as const };
      }

      // Link or create student request record
      let request = await tx.dishRequest.findFirst({
        where: { campaignId: campaign.id, userId: session.userId },
      });

      if (!request) {
        request = await tx.dishRequest.create({
          data: {
            campaignId: campaign.id,
            userId: session.userId,
            dishId: campaign.dishId,
            campusId: campaign.campusId,
            quantity: parsed.data.quantity,
            maxPrice: effectiveBudget,
            preferredDate: campaign.targetWindowDate,
            preferredWindow: campaign.targetWindowLabel,
            dietaryRequirement: campaign.dietaryRequirement,
            status: "CONFIRMED",
            isSimulated: false,
          },
        });
      } else {
        request = await tx.dishRequest.update({
          where: { id: request.id },
          data: { status: "CONFIRMED", quantity: parsed.data.quantity },
        });
      }

      const previousOrder = await tx.orderConfirmation.findFirst({
        where: {
          userId: session.userId,
          status: "FULFILLED",
          campaign: { dishId: campaign.dishId },
        },
      });

      const confirmation = existingConfirmation
        ? await tx.orderConfirmation.update({
            where: { id: existingConfirmation.id },
            data: {
              quotationId: quote.id,
              requestId: request.id,
              quantity: parsed.data.quantity,
              unitPrice: quote.sellingPrice,
              totalPrice: quote.sellingPrice * parsed.data.quantity,
              maxBudgetAtConfirmation: effectiveBudget,
              status: "CONFIRMED",
              cancelledAt: null,
              cancelReason: null,
              isRepeatPurchase: Boolean(previousOrder),
            },
          })
        : await tx.orderConfirmation.create({
            data: {
              campaignId: campaign.id,
              quotationId: quote.id,
              userId: session.userId,
              requestId: request.id,
              quantity: parsed.data.quantity,
              unitPrice: quote.sellingPrice,
              totalPrice: quote.sellingPrice * parsed.data.quantity,
              maxBudgetAtConfirmation: effectiveBudget,
              status: "CONFIRMED",
              isSimulated: false,
              isRepeatPurchase: Boolean(previousOrder),
            },
          });

      const newQty = currentConfirmedQty + parsed.data.quantity;
      const economics = calculateBatchEconomics({
        sellingPrice: quote.sellingPrice,
        variableCost: quote.variableCost,
        setupCost: quote.setupCost,
        confirmedQuantity: newQty,
        minOrderQuantityOverride: quote.minOrderQuantity,
      });

      const nextStatus = economics.isProductionUnlocked
        ? "THRESHOLD_REACHED"
        : "CONFIRMATION_OPEN";

      await tx.demandCampaign.update({
        where: { id: campaign.id },
        data: {
          confirmedOrderCount: newQty,
          status: nextStatus,
        },
      });

      return {
        status: 201 as const,
        confirmation,
        economics,
        campaignStatus: nextStatus,
      };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await syncCampaignTotals(campaignId);

    return NextResponse.json(
      {
        confirmation: result.confirmation,
        economics: result.economics,
        campaignStatus: result.campaignStatus,
        simulatedPaymentNotice:
          "Simulated confirmation only — no real order placed and no payment charged.",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Confirmation failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: campaignId } = await context.params;
    const session = await getCurrentSession();
    const { searchParams } = new URL(req.url);
    const reason = searchParams.get("reason") || "Cancelled by student before production.";

    const campaign = await prisma.demandCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    if (["PREPARING", "OUT_FOR_DELIVERY", "FULFILLED", "REVIEWED", "MENU_ELIGIBLE"].includes(campaign.status)) {
      return NextResponse.json(
        { error: "Cannot cancel after kitchen preparation has started." },
        { status: 409 }
      );
    }

    const existing = await prisma.orderConfirmation.findUnique({
      where: {
        campaignId_userId: { campaignId, userId: session.userId },
      },
    });

    if (!existing || existing.status === "CANCELLED") {
      return NextResponse.json(
        { error: "No active confirmation found to cancel." },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.orderConfirmation.update({
        where: { id: existing.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });
      if (existing.requestId) {
        await tx.dishRequest.update({
          where: { id: existing.requestId },
          data: { status: "CANCELLED" },
        });
      }
    });

    const synced = await syncCampaignTotals(campaignId);

    return NextResponse.json({
      cancelled: true,
      campaignStatus: synced?.status,
      confirmedOrderCount: synced?.confirmedOrderCount,
      message: "Simulated commitment released. Batch threshold recalculated.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cancellation failed" },
      { status: 500 }
    );
  }
}
