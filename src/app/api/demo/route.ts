import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { runSeed } from "../../../../prisma/seed";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import { recomputeMenuRecommendation, syncCampaignTotals } from "@/lib/services/sync";

const DemoActionSchema = z.object({
  action: z.enum([
    "reset",
    "simulate_confirmations",
    "reach_24_orders",
    "simulate_fulfil_hero",
    "simulate_repeat_orders",
    "trigger_insufficient_demo",
  ]),
  campaignId: z.string().optional(),
  count: z.number().int().min(1).max(12).default(4),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = DemoActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid simulation action." }, { status: 400 });
    }

    const { action, count } = parsed.data;

    if (action === "reset") {
      await runSeed();
      return NextResponse.json({
        ok: true,
        message: "Demonstration database reset to initial Masor Tenga scenario (16/20 confirmed, −₹120 profit).",
      });
    }

    const heroCampaign =
      (parsed.data.campaignId
        ? await prisma.demandCampaign.findUnique({ where: { id: parsed.data.campaignId } })
        : null) ??
      (await prisma.demandCampaign.findUnique({
        where: { slug: "masor-tenga-chennai-sunday" },
      }));

    if (!heroCampaign) {
      return NextResponse.json({ error: "Hero campaign not found. Try Reset Demo." }, { status: 404 });
    }

    if (action === "simulate_confirmations" || action === "reach_24_orders") {
      const quote = await prisma.restaurantQuotation.findFirst({
        where: { campaignId: heroCampaign.id, status: { in: ["ACTIVE", "ACCEPTED"] } },
        orderBy: { createdAt: "desc" },
      });
      if (!quote) {
        return NextResponse.json({ error: "No active quotation to confirm against." }, { status: 409 });
      }

      const existingUsers = await prisma.orderConfirmation.findMany({
        where: { campaignId: heroCampaign.id, status: { in: ["CONFIRMED", "FULFILLED"] } },
        select: { userId: true, quantity: true },
      });
      const confirmedUserIds = new Set(existingUsers.map((u) => u.userId));
      const currentQty = existingUsers.reduce((s, u) => s + u.quantity, 0);

      const targetAdd =
        action === "reach_24_orders" ? Math.max(0, 24 - currentQty) : count;
      const availableCapacity = Math.max(0, quote.maxBatchCapacity - currentQty);
      const addCount = Math.min(targetAdd, availableCapacity);

      if (addCount === 0) {
        return NextResponse.json({
          ok: true,
          message: `Campaign is already at ${currentQty} confirmed meals (capacity: ${quote.maxBatchCapacity}).`,
          confirmedOrderCount: currentQty,
        });
      }

      // Find simulated cohort students who haven't confirmed yet
      // (exclude Aditya's primary demo account so presenters can still confirm as Aditya!)
      const candidateUsers = await prisma.user.findMany({
        where: {
          role: "STUDENT",
          email: { contains: "@sim.unlisted.in" },
          id: { notIn: Array.from(confirmedUserIds) },
        },
        orderBy: { email: "asc" },
        take: addCount,
      });

      let added = 0;
      for (const u of candidateUsers) {
        const existingReq = await prisma.dishRequest.findFirst({
          where: { campaignId: heroCampaign.id, userId: u.id },
        });
        const reqRecord = existingReq
          ? await prisma.dishRequest.update({
              where: { id: existingReq.id },
              data: { status: "CONFIRMED", quantity: 1 },
            })
          : await prisma.dishRequest.create({
              data: {
                campaignId: heroCampaign.id,
                userId: u.id,
                dishId: heroCampaign.dishId,
                campusId: heroCampaign.campusId,
                quantity: 1,
                maxPrice: Math.max(quote.sellingPrice, 150),
                preferredDate: heroCampaign.targetWindowDate,
                preferredWindow: heroCampaign.targetWindowLabel,
                dietaryRequirement: heroCampaign.dietaryRequirement,
                status: "CONFIRMED",
                isSimulated: true,
              },
            });

        await prisma.orderConfirmation.upsert({
          where: { campaignId_userId: { campaignId: heroCampaign.id, userId: u.id } },
          update: {
            quotationId: quote.id,
            requestId: reqRecord.id,
            status: "CONFIRMED",
            unitPrice: quote.sellingPrice,
            totalPrice: quote.sellingPrice,
            isSimulated: true,
          },
          create: {
            campaignId: heroCampaign.id,
            quotationId: quote.id,
            userId: u.id,
            requestId: reqRecord.id,
            quantity: 1,
            unitPrice: quote.sellingPrice,
            totalPrice: quote.sellingPrice,
            maxBudgetAtConfirmation: Math.max(quote.sellingPrice, 150),
            status: "CONFIRMED",
            isSimulated: true,
            isRepeatPurchase: added % 3 === 0,
          },
        });
        added++;
      }

      const synced = await syncCampaignTotals(heroCampaign.id);
      const econ = calculateBatchEconomics({
        sellingPrice: quote.sellingPrice,
        variableCost: quote.variableCost,
        setupCost: quote.setupCost,
        confirmedQuantity: synced?.confirmedOrderCount ?? currentQty + added,
        minOrderQuantityOverride: quote.minOrderQuantity,
      });

      return NextResponse.json({
        ok: true,
        added,
        confirmedOrderCount: synced?.confirmedOrderCount,
        campaignStatus: synced?.status,
        economics: econ,
        message: `Simulated +${added} student confirmation(s). Now at ${econ.confirmedQuantity}/${quote.minOrderQuantity} meals (Batch profit: ₹${econ.batchProfit}).`,
      });
    }

    if (action === "simulate_fulfil_hero") {
      const quote = await prisma.restaurantQuotation.findFirst({
        where: { campaignId: heroCampaign.id, status: { in: ["ACTIVE", "ACCEPTED"] } },
        include: { restaurant: true },
        orderBy: { createdAt: "desc" },
      });
      if (!quote) {
        return NextResponse.json({ error: "No active quotation found." }, { status: 409 });
      }
      if (heroCampaign.confirmedOrderCount < quote.minOrderQuantity) {
        return NextResponse.json(
          {
            error: `Cannot simulate fulfilment below break-even (${heroCampaign.confirmedOrderCount}/${quote.minOrderQuantity}). Add confirmations first.`,
          },
          { status: 409 }
        );
      }

      const econ = calculateBatchEconomics({
        sellingPrice: quote.sellingPrice,
        variableCost: quote.variableCost,
        setupCost: quote.setupCost,
        confirmedQuantity: heroCampaign.confirmedOrderCount,
        minOrderQuantityOverride: quote.minOrderQuantity,
      });

      const batch = await prisma.$transaction(async (tx) => {
        await tx.restaurantQuotation.update({
          where: { id: quote.id },
          data: { status: "ACCEPTED" },
        });
        const existing = await tx.productionBatch.findFirst({
          where: { campaignId: heroCampaign.id },
        });
        const b = existing
          ? await tx.productionBatch.update({
              where: { id: existing.id },
              data: {
                confirmedQuantity: econ.confirmedQuantity,
                grossFoodSales: econ.grossFoodSales,
                totalVariableCost: econ.totalVariableCost,
                netBatchProfit: econ.batchProfit,
                status: "FULFILLED",
                startedAt: new Date(Date.now() - 3600000 * 2),
                outForDeliveryAt: new Date(Date.now() - 3600000),
                fulfilledAt: new Date(),
              },
            })
          : await tx.productionBatch.create({
              data: {
                campaignId: heroCampaign.id,
                quotationId: quote.id,
                restaurantId: quote.restaurantId,
                batchNumber: 3,
                confirmedQuantity: econ.confirmedQuantity,
                sellingPrice: quote.sellingPrice,
                variableCost: quote.variableCost,
                setupCost: quote.setupCost,
                grossFoodSales: econ.grossFoodSales,
                totalVariableCost: econ.totalVariableCost,
                netBatchProfit: econ.batchProfit,
                status: "FULFILLED",
                startedAt: new Date(Date.now() - 3600000 * 2),
                outForDeliveryAt: new Date(Date.now() - 3600000),
                fulfilledAt: new Date(),
                isSimulated: true,
              },
            });

        await tx.fulfilmentEvent.createMany({
          data: [
            { batchId: b.id, status: "ACCEPTED", note: "Simulated: Partner accepted viable batch.", actorRole: "RESTAURANT", actorName: quote.restaurant.name },
            { batchId: b.id, status: "PREPARING", note: "Simulated: Meals prepared in kitchen.", actorRole: "RESTAURANT", actorName: quote.restaurant.name },
            { batchId: b.id, status: "OUT_FOR_DELIVERY", note: "Simulated: Dispatched to campus drop points.", actorRole: "RESTAURANT", actorName: quote.restaurant.name },
            { batchId: b.id, status: "FULFILLED", note: `Simulated: ${econ.confirmedQuantity} meals delivered.`, actorRole: "RESTAURANT", actorName: quote.restaurant.name },
          ],
        });
        await tx.orderConfirmation.updateMany({
          where: { campaignId: heroCampaign.id, status: "CONFIRMED" },
          data: { status: "FULFILLED" },
        });
        await tx.demandCampaign.update({
          where: { id: heroCampaign.id },
          data: { status: "FULFILLED" },
        });
        return b;
      });

      const recommendation = await recomputeMenuRecommendation({
        dishId: heroCampaign.dishId,
        restaurantId: batch.restaurantId,
        campusId: heroCampaign.campusId,
      });

      return NextResponse.json({
        ok: true,
        batch,
        recommendation,
        message: `Simulated full batch fulfilment (${econ.confirmedQuantity} meals, ₹${econ.batchProfit} profit).`,
      });
    }

    if (action === "simulate_repeat_orders") {
      const batch = await prisma.productionBatch.findFirst({
        where: { campaignId: heroCampaign.id, status: "FULFILLED" },
      });
      if (!batch) {
        return NextResponse.json(
          { error: "Fulfil the batch first before simulating repeat-purchase feedback." },
          { status: 409 }
        );
      }

      const simUsers = await prisma.user.findMany({
        where: { role: "STUDENT", email: { contains: "@sim.unlisted.in" } },
        take: 6,
      });

      for (const u of simUsers) {
        await prisma.customerFeedback.upsert({
          where: { batchId_userId: { batchId: batch.id, userId: u.id } },
          update: { rating: 5, wouldOrderAgain: true, pricePerception: "FAIR" },
          create: {
            campaignId: heroCampaign.id,
            batchId: batch.id,
            userId: u.id,
            rating: 5,
            wouldOrderAgain: true,
            comment: "Simulated repeat-order intent: would order again next Sunday.",
            pricePerception: "FAIR",
            isSimulated: true,
          },
        });
      }

      await prisma.orderConfirmation.updateMany({
        where: { campaignId: heroCampaign.id, userId: { in: simUsers.map((u) => u.id) } },
        data: { isRepeatPurchase: true },
      });

      const recommendation = await recomputeMenuRecommendation({
        dishId: heroCampaign.dishId,
        restaurantId: batch.restaurantId,
        campusId: heroCampaign.campusId,
      });

      await prisma.demandCampaign.update({
        where: { id: heroCampaign.id },
        data: { status: recommendation.meetsAllThresholds ? "MENU_ELIGIBLE" : "REVIEWED" },
      });

      return NextResponse.json({
        ok: true,
        recommendation,
        message: recommendation.meetsAllThresholds
          ? "Simulated repeat orders recorded! Masor Tenga now meets all thresholds for Permanent Menu Listing."
          : "Simulated repeat feedback recorded. Updated menu eligibility metrics.",
      });
    }

    if (action === "trigger_insufficient_demo") {
      const duck = await prisma.demandCampaign.findUnique({
        where: { slug: "duck-curry-insufficient-demo" },
      });
      return NextResponse.json({
        ok: true,
        campaignId: duck?.id,
        message: "Opened insufficient-demand demonstration case (Assamese Duck Curry: 8/18 meals).",
      });
    }

    return NextResponse.json({ error: "Unsupported demo action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Demo action failed" },
      { status: 500 }
    );
  }
}
