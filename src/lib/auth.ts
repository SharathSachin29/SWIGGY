import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/domain/constants";

const COOKIE_NAME = "unlisted_demo_session";

function getSecret(): string {
  return process.env.SESSION_SECRET || "swiggy-unlisted-local-demo-session-key";
}

function signPayload(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("hex");
}

export interface SessionContext {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  restaurantId?: string | null;
}

export function encodeSessionCookie(userId: string, role: UserRole): string {
  const payload = Buffer.from(JSON.stringify({ userId, role })).toString("base64url");
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function decodeSessionCookie(value: string): { userId: string; role: UserRole } | null {
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = signPayload(payload);
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof parsed.userId === "string" && typeof parsed.role === "string") {
      return { userId: parsed.userId, role: parsed.role as UserRole };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSessionCookieName(): Promise<string> {
  return COOKIE_NAME;
}

/**
 * Resolves the active demo account from the signed session cookie.
 * Falls back cleanly to Aditya (the seeded demo student) so judges can explore immediately.
 */
export async function getCurrentSession(): Promise<SessionContext> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;

  if (raw) {
    const decoded = decodeSessionCookie(raw);
    if (decoded) {
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { restaurants: { select: { id: true }, take: 1 } },
      });
      if (user) {
        return {
          userId: user.id,
          name: user.name,
          email: user.email,
          role: user.role as UserRole,
          restaurantId: user.restaurants[0]?.id ?? null,
        };
      }
    }
  }

  // Default demo user: Aditya
  const fallbackUser =
    (await prisma.user.findUnique({
      where: { email: "aditya@demo.unlisted.in" },
      include: { restaurants: { select: { id: true }, take: 1 } },
    })) ??
    (await prisma.user.findFirst({
      where: { role: "STUDENT" },
      include: { restaurants: { select: { id: true }, take: 1 } },
    }));

  if (!fallbackUser) {
    throw new Error("No users found in database. Run npm run db:seed first.");
  }

  return {
    userId: fallbackUser.id,
    name: fallbackUser.name,
    email: fallbackUser.email,
    role: fallbackUser.role as UserRole,
    restaurantId: fallbackUser.restaurants[0]?.id ?? null,
  };
}

export async function requireRole(allowed: UserRole[]): Promise<SessionContext> {
  const session = await getCurrentSession();
  if (!allowed.includes(session.role)) {
    throw new Error(
      `FORBIDDEN: Action requires role ${allowed.join(" or ")}, active role is ${session.role}. Switch account in the Demo bar.`
    );
  }
  return session;
}

export { COOKIE_NAME };
