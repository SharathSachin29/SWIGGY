import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getCurrentSession();
    const targetUser =
      session.role === "STUDENT"
        ? await prisma.user.findUnique({ where: { id: session.userId } })
        : await prisma.user.findUnique({ where: { email: "aditya@demo.unlisted.in" } });

    if (!targetUser) {
      return NextResponse.json({ profile: null, user: null });
    }

    const profile = await prisma.studentProfile.findUnique({
      where: { userId: targetUser.id },
      include: {
        campus: true,
        preferences: {
          include: {
            dish: {
              include: {
                cuisine: true,
                availabilityChecks: {
                  include: { matchedRestaurant: true },
                  orderBy: { checkedAt: "desc" },
                  take: 1,
                },
                campaigns: {
                  where: { scenarioTag: { not: "HISTORICAL" } },
                  include: {
                    quotations: {
                      where: { status: { in: ["ACTIVE", "ACCEPTED"] } },
                      orderBy: { createdAt: "desc" },
                      take: 1,
                    },
                  },
                  orderBy: { createdAt: "desc" },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ user: targetUser, profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load profile" },
      { status: 500 }
    );
  }
}

const ProfileUpdateSchema = z.object({
  name: z.string().min(2).max(80),
  campusId: z.string().min(1),
  hometownCity: z.string().min(2).max(80),
  homeState: z.string().min(2).max(80),
  dietaryType: z.enum(["VEG", "NON_VEG", "EGGETARIAN"]),
  allergies: z.array(z.string()).default([]),
  budgetPerMeal: z.number().int().min(60).max(1000),
  preferredDays: z.array(z.string()).min(1),
  preferredMealWindow: z.string().min(3),
  deliveryLocation: z.string().min(3).max(160),
  preferredCuisines: z.array(z.string()).default([]),
  favouriteDishIds: z.array(z.string()).default([]),
});

export async function PUT(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    const body = await req.json();
    const parsed = ProfileUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const campus = await prisma.campus.findUnique({ where: { id: data.campusId } });
    if (!campus) {
      return NextResponse.json({ error: "Selected campus not found." }, { status: 404 });
    }

    // Check contradictory dietary selection against chosen favourite dishes (warning only unless avoided)
    const favDishes = await prisma.dish.findMany({
      where: { id: { in: data.favouriteDishIds } },
    });
    const dietaryWarnings =
      data.dietaryType === "VEG"
        ? favDishes
            .filter((d) => d.dietaryType !== "VEG")
            .map((d) => `${d.canonicalName} is tagged ${d.dietaryType}`)
        : [];

    const userId =
      session.role === "STUDENT"
        ? session.userId
        : (await prisma.user.findUnique({ where: { email: "aditya@demo.unlisted.in" } }))?.id;

    if (!userId) {
      return NextResponse.json({ error: "Student account not found." }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { name: data.name },
      });

      const profile = await tx.studentProfile.upsert({
        where: { userId },
        update: {
          campusId: data.campusId,
          hometownCity: data.hometownCity,
          homeState: data.homeState,
          dietaryType: data.dietaryType,
          allergies: JSON.stringify(data.allergies),
          budgetPerMeal: data.budgetPerMeal,
          preferredDays: JSON.stringify(data.preferredDays),
          preferredMealWindow: data.preferredMealWindow,
          deliveryLocation: data.deliveryLocation,
          preferredCuisines: JSON.stringify(data.preferredCuisines),
          onboardingCompleted: true,
        },
        create: {
          userId,
          campusId: data.campusId,
          hometownCity: data.hometownCity,
          homeState: data.homeState,
          dietaryType: data.dietaryType,
          allergies: JSON.stringify(data.allergies),
          budgetPerMeal: data.budgetPerMeal,
          preferredDays: JSON.stringify(data.preferredDays),
          preferredMealWindow: data.preferredMealWindow,
          deliveryLocation: data.deliveryLocation,
          preferredCuisines: JSON.stringify(data.preferredCuisines),
          onboardingCompleted: true,
        },
      });

      await tx.foodPreference.deleteMany({
        where: { studentProfileId: profile.id },
      });

      const uniqueDishIds = Array.from(new Set(data.favouriteDishIds));
      for (const dishId of uniqueDishIds) {
        await tx.foodPreference.create({
          data: {
            studentProfileId: profile.id,
            dishId,
            preferenceType: "FAVOURITE",
            source: "EXPLICIT",
          },
        });
      }

      return tx.studentProfile.findUnique({
        where: { id: profile.id },
        include: {
          campus: true,
          preferences: { include: { dish: { include: { cuisine: true } } } },
        },
      });
    });

    return NextResponse.json({
      profile: updated,
      warnings: dietaryWarnings,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save profile" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const session = await getCurrentSession();
    const userId =
      session.role === "STUDENT"
        ? session.userId
        : (await prisma.user.findUnique({ where: { email: "aditya@demo.unlisted.in" } }))?.id;

    if (!userId) {
      return NextResponse.json({ error: "Student account not found." }, { status: 404 });
    }

    const existing = await prisma.studentProfile.findUnique({ where: { userId } });
    if (existing) {
      await prisma.studentProfile.delete({ where: { id: existing.id } });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete profile" },
      { status: 500 }
    );
  }
}
