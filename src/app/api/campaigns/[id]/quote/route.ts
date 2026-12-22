import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { validateRestaurantQuote } from "@/lib/domain/economics";

const QuoteBodySchema = z.object({
  restaurantId: z.string().min(1).optional(),
  sellingPrice: z.number().finite(),
  variableCost: z.number().finite(),
  setupCost: z.number().finite(),
  maxBatchCapacity: z.number().int(),
  minOrderQuantityOverride: z.number().int().positive().optional(),
  prepTimeMinutes: z.number().int().min(15).max(360).default(90),
  ingredients: z.array(z.string()).default([]),
  allergenDeclaration: z.array(z.string()).default([]),
  deliveryWindowLabel: z.string().min(3),
  deliveryDate: z.string().min(4),
  expiresAt: z.string().min(4),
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
            "Role check: Only Restaurant Partner or Operations accounts can submit quotations. Switch to Restaurant in the Demo bar.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = QuoteBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const campaign = await prisma.demandCampaign.findUnique({
      where: { id: campaignId },
      include: { dish: true },
    });
    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    const validation = validateRestaurantQuote(
      parsed.data,
      campaign.maxCompatibleBudget
    );

    if (!validation.valid || !validation.economics) {
      return NextResponse.json(
        {
          error: validation.errors.join(" "),
          validationErrors: validation.errors,
        },
        { status: 400 }
      );
    }

    const restaurantId =
      parsed.data.restaurantId ||
      session.restaurantId ||
      (await prisma.restaurant.findFirst({ where: { isPartner: true } }))?.id;

    if (!restaurantId) {
      return NextResponse.json({ error: "Partner restaurant not found." }, { status: 404 });
    }

    const exceedsBudget = parsed.data.sellingPrice > campaign.maxCompatibleBudget;
    const econ = validation.economics;

    const quote = await prisma.$transaction(async (tx) => {
      // Withdraw any previous active quotation on the same campaign
      await tx.restaurantQuotation.updateMany({
        where: { campaignId: campaign.id, status: "ACTIVE" },
        data: { status: "WITHDRAWN" },
      });

      const created = await tx.restaurantQuotation.create({
        data: {
          campaignId: campaign.id,
          restaurantId,
          sellingPrice: Math.round(parsed.data.sellingPrice),
          variableCost: Math.round(parsed.data.variableCost),
          setupCost: Math.round(parsed.data.setupCost),
          contributionPerMeal: Math.round(econ.contributionPerMeal),
          minOrderQuantity: econ.minOrderQuantity,
          maxBatchCapacity: parsed.data.maxBatchCapacity,
          prepTimeMinutes: parsed.data.prepTimeMinutes,
          ingredients: JSON.stringify(parsed.data.ingredients),
          allergenDeclaration: JSON.stringify(parsed.data.allergenDeclaration),
          deliveryWindowLabel: parsed.data.deliveryWindowLabel,
          deliveryDate: parsed.data.deliveryDate,
          expiresAt: new Date(parsed.data.expiresAt),
          status: exceedsBudget ? "REJECTED" : "ACTIVE",
          rejectionReason: exceedsBudget
            ? `Selling price ₹${parsed.data.sellingPrice} exceeds campaign max budget ₹${campaign.maxCompatibleBudget}.`
            : null,
        },
        include: { restaurant: true },
      });

      await tx.demandCampaign.update({
        where: { id: campaign.id },
        data: {
          status: exceedsBudget ? "QUOTE_ABOVE_BUDGET" : "CONFIRMATION_OPEN",
          failureReason: exceedsBudget
            ? `Quoted price (₹${parsed.data.sellingPrice}) exceeded compatible student budgets (up to ₹${campaign.maxCompatibleBudget}).`
            : null,
          failureExplanation: exceedsBudget
            ? "Students were not charged. Partner may revise the quote to match the campaign budget band or optimize batch setup cost."
            : null,
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        quotation: quote,
        economics: econ,
        warnings: validation.warnings,
        campaignStatus: exceedsBudget ? "QUOTE_ABOVE_BUDGET" : "CONFIRMATION_OPEN",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit quotation" },
      { status: 500 }
    );
  }
}
