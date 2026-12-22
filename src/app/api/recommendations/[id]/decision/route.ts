import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";

const DecisionSchema = z.object({
  decision: z.enum(["APPROVED_FOR_PILOT", "DECLINED"]),
  note: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getCurrentSession();

    if (session.role !== "RESTAURANT" && session.role !== "OPERATIONS") {
      return NextResponse.json(
        {
          error:
            "Role check: Switch to Restaurant Partner or Operations account to approve or decline permanent menu recommendations.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = DecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid decision." }, { status: 400 });
    }

    const rec = await prisma.menuRecommendation.findUnique({ where: { id } });
    if (!rec) {
      return NextResponse.json({ error: "Recommendation not found." }, { status: 404 });
    }

    if (parsed.data.decision === "APPROVED_FOR_PILOT" && !rec.meetsAllThresholds) {
      return NextResponse.json(
        {
          error:
            "Guardrail: Cannot approve permanent menu listing until all proposed pilot thresholds are met across multiple batches.",
        },
        { status: 409 }
      );
    }

    const updated = await prisma.menuRecommendation.update({
      where: { id },
      data: {
        status: parsed.data.decision,
        restaurantDecisionNote:
          parsed.data.note ||
          (parsed.data.decision === "APPROVED_FOR_PILOT"
            ? "Approved as a proposed permanent menu listing candidate (prototype only — live Swiggy menus untouched)."
            : "Deferred by partner kitchen."),
        decidedAt: new Date(),
      },
      include: { dish: true, restaurant: true, campus: true },
    });

    return NextResponse.json({
      recommendation: updated,
      liveMenuNotice:
        "Prototype simulation: no live Swiggy restaurant menu was modified.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Decision failed" },
      { status: 500 }
    );
  }
}
