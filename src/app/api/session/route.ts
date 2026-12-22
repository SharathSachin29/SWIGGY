import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  COOKIE_NAME,
  encodeSessionCookie,
  getCurrentSession,
} from "@/lib/auth";
import type { UserRole } from "@/lib/domain/constants";

export async function GET() {
  try {
    const session = await getCurrentSession();
    const accounts = await prisma.user.findMany({
      where: {
        email: {
          in: [
            "aditya@demo.unlisted.in",
            "partner@eastkitchen.demo",
            "ops@swiggy.demo",
          ],
        },
      },
      include: {
        restaurants: { select: { id: true, name: true } },
        profile: { select: { hometownCity: true, homeState: true, budgetPerMeal: true } },
      },
      orderBy: { role: "desc" },
    });

    return NextResponse.json({ session, accounts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load session" },
      { status: 500 }
    );
  }
}

const SwitchSchema = z.object({
  userId: z.string().min(1).optional(),
  role: z.enum(["STUDENT", "RESTAURANT", "OPERATIONS"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid account switch request." },
        { status: 400 }
      );
    }

    let user = null;
    if (parsed.data.userId) {
      user = await prisma.user.findUnique({
        where: { id: parsed.data.userId },
        include: { restaurants: { select: { id: true } } },
      });
    } else if (parsed.data.role) {
      const emailByRole: Record<UserRole, string> = {
        STUDENT: "aditya@demo.unlisted.in",
        RESTAURANT: "partner@eastkitchen.demo",
        OPERATIONS: "ops@swiggy.demo",
      };
      user = await prisma.user.findUnique({
        where: { email: emailByRole[parsed.data.role] },
        include: { restaurants: { select: { id: true } } },
      });
    }

    if (!user) {
      return NextResponse.json({ error: "Demo account not found." }, { status: 404 });
    }

    const token = encodeSessionCookie(user.id, user.role as UserRole);
    const res = NextResponse.json({
      session: {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurants[0]?.id ?? null,
      },
    });

    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to switch session" },
      { status: 500 }
    );
  }
}
