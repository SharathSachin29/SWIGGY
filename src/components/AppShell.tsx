"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  UtensilsCrossed,
  ChefHat,
  BarChart3,
  SlidersHorizontal,
  X,
  RotateCcw,
  Users,
  CheckCircle2,
  Repeat,
  AlertTriangle,
  Search,
  UserCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SessionInfo {
  userId: string;
  name: string;
  email: string;
  role: "STUDENT" | "RESTAURANT" | "OPERATIONS";
  restaurantId?: string | null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/session", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSession(data.session);
      }
    } catch {
      // ignore initial offline error
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const showToast = (text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 4200);
  };

  const switchRole = async (role: "STUDENT" | "RESTAURANT" | "OPERATIONS", redirectTo?: string) => {
    setBusy(`role-${role}`);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Switch failed");
      setSession(data.session);
      showToast(`Switched active account to ${data.session.name}`);
      if (redirectTo) {
        setDrawerOpen(false);
        router.push(redirectTo);
      }
      router.refresh();
      window.dispatchEvent(new Event("unlisted:state-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Switch failed", "err");
    } finally {
      setBusy(null);
    }
  };

  const runDemoAction = async (
    action:
      | "reset"
      | "simulate_confirmations"
      | "reach_24_orders"
      | "simulate_fulfil_hero"
      | "simulate_repeat_orders"
      | "trigger_insufficient_demo",
    count?: number
  ) => {
    setBusy(action);
    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, count }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Demo action failed");
      showToast(data.message || "Simulation updated");
      if (action === "trigger_insufficient_demo" && data.campaignId) {
        router.push(`/campaigns/${data.campaignId}`);
      }
      router.refresh();
      window.dispatchEvent(new Event("unlisted:state-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed", "err");
    } finally {
      setBusy(null);
    }
  };

  const navItems = [
    { href: "/", label: "Discover", icon: UtensilsCrossed, match: (p: string) => p === "/" },
    { href: "/search", label: "Search", icon: Search, match: (p: string) => p.startsWith("/search") },
    { href: "/onboarding", label: "Profile", icon: UserCheck, match: (p: string) => p.startsWith("/onboarding") },
    { href: "/restaurant", label: "Restaurant", icon: ChefHat, match: (p: string) => p.startsWith("/restaurant") },
    { href: "/operations", label: "Operations", icon: BarChart3, match: (p: string) => p.startsWith("/operations") },
  ];

  const roleBadgeLabel =
    session?.role === "RESTAURANT"
      ? "Partner Kitchen"
      : session?.role === "OPERATIONS"
      ? "Swiggy Ops"
      : "Student";

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Editorial Top Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white font-serif font-bold text-lg shadow-sm">
              U
            </span>
            <div className="leading-none">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-bold tracking-tight text-ink">
                  Swiggy <span className="font-serif font-semibold text-brand">Unlisted</span>
                </span>
              </div>
              <p className="mt-0.5 text-[10px] font-medium tracking-wide text-ink-muted hidden sm:block">
                FOOD FOR THOUGHT 2.0 · DEMO PROTOTYPE
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = item.match(pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                    active
                      ? "bg-surface text-ink border border-border shadow-sm"
                      : "text-ink-secondary hover:bg-muted hover:text-ink"
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5", active && "text-brand")} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-border-strong transition-colors shadow-sm"
              aria-label="Open judge demonstration controls"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-brand" />
              <span className="hidden sm:inline">Demo Mode</span>
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand">
                {roleBadgeLabel}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Bottom-style inline nav */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-border px-3 py-1.5 bg-canvas">
          {navItems.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium",
                  active
                    ? "bg-brand-soft text-brand"
                    : "text-ink-secondary hover:bg-muted"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      {/* Subtle honest disclosure footer */}
      <footer className="border-t border-border bg-surface/60">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-4 sm:px-6 lg:px-8 py-4 text-xs text-ink-muted">
          <p>
            <strong className="font-semibold text-ink-secondary">Swiggy Unlisted</strong> — Simulated competition prototype for Food for Thought 2.0. No real orders, payments, or live restaurant menu modifications are performed.
          </p>
          <p className="font-mono text-[11px] shrink-0">
            MCP Mode: Simulation Adapter Ready
          </p>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={cn(
            "fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-elevated max-w-lg w-[92vw] sm:w-auto",
            toast.tone === "ok"
              ? "border-forest-border bg-surface text-ink"
              : "border-crimson-border bg-crimson-soft text-crimson"
          )}
        >
          {toast.text}
        </div>
      )}

      {/* Discreet Judge Demonstration Controls Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-ink/25 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-sm flex-col bg-surface border-l border-border shadow-elevated overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-ink flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-brand" />
                  Judge Demonstration Panel
                </h2>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  All actions below modify simulated demo data only.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-ink-secondary hover:bg-muted"
                aria-label="Close demo panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-6 flex-1">
              {/* Account Switcher */}
              <section>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2.5">
                  Active Demo Account
                </p>
                <div className="space-y-2">
                  {[
                    {
                      role: "STUDENT" as const,
                      title: "Aditya Baruah (Student)",
                      sub: "From Guwahati · Studying in Chennai · ₹150 budget",
                      route: "/",
                    },
                    {
                      role: "RESTAURANT" as const,
                      title: "East Coast Regional Kitchen",
                      sub: "Partner kitchen · Batch quotes & fulfilment",
                      route: "/restaurant",
                    },
                    {
                      role: "OPERATIONS" as const,
                      title: "Swiggy Marketplace Ops",
                      sub: "Demand funnel, clusters & menu graduation",
                      route: "/operations",
                    },
                  ].map((acct) => {
                    const isActive = session?.role === acct.role;
                    return (
                      <button
                        key={acct.role}
                        type="button"
                        disabled={busy !== null}
                        onClick={() => switchRole(acct.role, acct.route)}
                        className={cn(
                          "w-full rounded-xl border p-3 text-left transition-colors",
                          isActive
                            ? "border-brand bg-brand-soft"
                            : "border-border bg-canvas hover:border-border-strong"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-ink">
                            {acct.title}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-bold uppercase text-brand">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-secondary">{acct.sub}</p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step-by-step 3-minute simulation controls */}
              <section>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2.5">
                  Masor Tenga Scenario Controls (Simulated)
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => runDemoAction("simulate_confirmations", 4)}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-muted disabled:opacity-50"
                  >
                    <Users className="h-4 w-4 text-brand shrink-0" />
                    <div>
                      <p>Simulate +4 student confirmations</p>
                      <p className="text-[11px] font-normal text-ink-muted">
                        Moves 16 → 20 break-even (unlocks production)
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => runDemoAction("reach_24_orders")}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-muted disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4 text-forest shrink-0" />
                    <div>
                      <p>Reach 24 confirmed meals</p>
                      <p className="text-[11px] font-normal text-ink-muted">
                        Gross ₹3,576 · Cost ₹2,856 + ₹600 · Profit ₹120
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => runDemoAction("simulate_fulfil_hero")}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-muted disabled:opacity-50"
                  >
                    <ChefHat className="h-4 w-4 text-brand shrink-0" />
                    <div>
                      <p>Simulate batch fulfilment</p>
                      <p className="text-[11px] font-normal text-ink-muted">
                        Marks batch accepted → preparing → fulfilled
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => runDemoAction("simulate_repeat_orders")}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-muted disabled:opacity-50"
                  >
                    <Repeat className="h-4 w-4 text-forest shrink-0" />
                    <div>
                      <p>Generate repeat-purchase feedback</p>
                      <p className="text-[11px] font-normal text-ink-muted">
                        Unlocks 3-batch permanent menu recommendation
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => runDemoAction("trigger_insufficient_demo")}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-amber-border bg-amber-soft px-3.5 py-2.5 text-left text-sm font-medium text-amber hover:opacity-90 disabled:opacity-50"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <div>
                      <p>View insufficient-demand failure</p>
                      <p className="text-[11px] font-normal opacity-80">
                        Assamese Duck Curry: 8 / 18 minimum meals
                      </p>
                    </div>
                  </button>
                </div>
              </section>
            </div>

            <div className="border-t border-border p-4 bg-canvas">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runDemoAction("reset")}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-crimson-border bg-crimson-soft px-4 py-2.5 text-sm font-semibold text-crimson hover:opacity-90 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                {busy === "reset" ? "Resetting demo..." : "Reset Complete Demonstration"}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
