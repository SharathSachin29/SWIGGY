import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { recomputeMenuRecommendation } from "@/lib/services/sync";

const FeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  wouldOrderAgain: z.boolean(),
  comment: z.string().max(400).default(""),
  pricePerception: z.enum(["GREAT_VALUE", "FAIR", "HIGH"]).default("FAIR"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: campaignId } = await context.params;
    const session = await getCurrentSession();
    const body = await req.json();
    const parsed = FeedbackSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const campaign = await prisma.demandCampaign.findUnique({
      where: { id: campaignId },
      include: { batches: { orderBy: { createdAt: "desc" }, take: 1 } },
    });

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    const batch = campaign.batches[0];
    if (!batch || batch.status !== "FULFILLED") {
      return NextResponse.json(
        { error: "Feedback opens only after the batch is marked fulfilled." },
        { status: 409 }
      );
    }

    const feedback = await prisma.customerFeedback.upsert({
      where: {
        batchId_userId: { batchId: batch.id, userId: session.userId },
      },
      update: {
        rating: parsed.data.rating,
        wouldOrderAgain: parsed.data.wouldOrderAgain,
        comment: parsed.data.comment,
        pricePerception: parsed.data.pricePerception,
      },
      create: {
        campaignId: campaign.id,
        batchId: batch.id,
        userId: session.userId,
        rating: parsed.data.rating,
        wouldOrderAgain: parsed.data.wouldOrderAgain,
        comment: parsed.data.comment,
        pricePerception: parsed.data.pricePerception,
        isSimulated: false,
      },
    });

    const recommendation = await recomputeMenuRecommendation({
      dishId: campaign.dishId,
      restaurantId: batch.restaurantId,
      campusId: campaign.campusId,
    });

    const nextStatus = recommendation.meetsAllThresholds ? "MENU_ELIGIBLE" : "REVIEWED";

    if (["FULFILLED", "REVIEWED"].includes(campaign.status)) {
      await prisma.demandCampaign.update({
        where: { id: campaign.id },
        data: { status: nextStatus },
      });
    }

    return NextResponse.json(
      {
        feedback,
        campaignStatus: nextStatus,
        menuRecommendation: recommendation,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save feedback" },
      { status: 500 }
    );
  }
}
