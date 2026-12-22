"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  MapPin,
  ArrowRight,
  Clock,
  Users,
  Sparkles,
  CheckCircle2,
  Lock,
  Unlock,
} from "lucide-react";
import {
  AvailabilityBadge,
  DietaryMark,
  DishThumbnail,
  StatusPill,
} from "@/components/StatusBadge";
import { formatDateShort, formatINR, safeParseJson } from "@/lib/utils";

interface CampaignSummary {
  id: string;
  slug: string;
  title: string;
  status: string;
  targetWindowDate: string;
  targetWindowLabel: string;
  minCompatibleBudget: number;
  maxCompatibleBudget: number;
  predictedInterestCount: number;
  explicitRequestCount: number;
  confirmedOrderCount: number;
  isSimulated: boolean;
  scenarioTag: string;
  dish: {
    id: string;
    canonicalName: string;
    imageUrl: string;
    dietaryType: string;
    estimatedPriceMin: number;
    estimatedPriceMax: number;
    cuisine: { name: string };
  };
  campus: { name: string; neighborhood: string; city: string };
  activeQuote: {
    id: string;
    sellingPrice: number;
    minOrderQuantity: number;
    maxBatchCapacity: number;
    expiresAt: string;
    restaurant: { name: string };
  } | null;
  economics: {
    breakEvenQuantity: number;
    minOrderQuantity: number;
    batchProfit: number;
    isProductionUnlocked: boolean;
  } | null;
  userRequest: { id: string; status: string; quantity: number; maxPrice: number } | null;
  userConfirmation: { id: string; status: string; quantity: number; unitPrice: number } | null;
}

interface PreferenceDishItem {
  id: string;
  dish: {
    id: string;
    canonicalName: string;
    description: string;
    imageUrl: string;
    dietaryType: string;
    estimatedPriceMin: number;
    estimatedPriceMax: number;
    cuisine: { name: string };
    availabilityChecks: Array<{
      status: string;
      matchedItemName: string | null;
      matchedPrice: number | null;
      matchedRestaurant: { name: string } | null;
    }>;
    campaigns: Array<{
      id: string;
      status: string;
      explicitRequestCount: number;
      confirmedOrderCount: number;
      predictedInterestCount: number;
      quotations: Array<{ sellingPrice: number; minOrderQuantity: number }>;
    }>;
  };
}

interface ProfileData {
  user: { id: string; name: string; email: string } | null;
  profile: {
    hometownCity: string;
    homeState: string;
    budgetPerMeal: number;
    deliveryLocation: string;
    preferredMealWindow: string;
    preferredDays: string;
    campus: { id: string; name: string; city: string; neighborhood: string };
    preferences: PreferenceDishItem[];
  } | null;
}

export default function StudentHomePage() {
  const router = useRouter();
  const [profileData, setProfileData] = useState<ProfileData | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [pRes, cRes] = await Promise.all([
        fetch("/api/profile", { cache: "no-store" }),
        fetch("/api/campaigns", { cache: "no-store" }),
      ]);
      if (!pRes.ok || !cRes.ok) throw new Error("Unable to load campus marketplace data.");
      const pJson = await pRes.json();
      const cJson = await cRes.json();
      setProfileData(pJson);
      setCampaigns(cJson.campaigns ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const handler = () => loadData();
    window.addEventListener("unlisted:state-changed", handler);
    return () => window.removeEventListener("unlisted:state-changed", handler);
  }, [loadData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    const campusParam = profileData?.profile?.campus?.id
      ? `&campusId=${encodeURIComponent(profileData.profile.campus.id)}`
      : "";
    router.push(`/search?q=${encodeURIComponent(q)}${campusParam}`);
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 rounded-2xl bg-muted" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-80 rounded-2xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-crimson-border bg-crimson-soft p-6 text-crimson">
        <p className="font-semibold">Something went wrong loading Swiggy Unlisted.</p>
        <p className="mt-1 text-sm">{error}</p>
        <button
          type="button"
          onClick={loadData}
          className="mt-4 rounded-lg bg-surface px-4 py-2 text-sm font-medium text-ink border border-border"
        >
          Retry
        </button>
      </div>
    );
  }

  const profile = profileData?.profile;
  const firstName = profileData?.user?.name?.split(" ")[0] ?? "Student";
  const prefItems = profile?.preferences ?? [];

  const missingDishes = prefItems.filter((p) => {
    const status = p.dish.availabilityChecks[0]?.status ?? "UNAVAILABLE";
    return status !== "AVAILABLE";
  });
  const nearbyDishes = prefItems.filter(
    (p) => p.dish.availabilityChecks[0]?.status === "AVAILABLE"
  );

  const upcomingBatches = campaigns.filter(
    (c) =>
      c.activeQuote &&
      ["CONFIRMATION_OPEN", "THRESHOLD_REACHED", "RESTAURANT_ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"].includes(
        c.status
      )
  );
  const myTracked = campaigns.filter((c) => c.userRequest || c.userConfirmation);
  const hour = new Date().getHours();
  const greetingTime = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-10">
      {/* Compact Editorial Greeting + Primary Search Action */}
      <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-card">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-ink-secondary mb-3">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                {profile?.campus.name ?? "Adyar Engineering & Tech Campus (Simulated)"}
              </span>
              <span className="text-border-strong hidden sm:inline">·</span>
              <span className="text-ink-muted">
                {profile ? `From ${profile.hometownCity}, ${profile.homeState}` : "Personalize profile"}
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
              {greetingTime}, {firstName}.
            </h1>
            <p className="mt-1.5 text-base sm:text-lg text-ink-secondary">
              A taste of home, wherever you study.
            </p>
            {profile ? (
              <p className="mt-2 text-xs text-ink-muted">
                Budget target: <strong className="text-ink">{formatINR(profile.budgetPerMeal)}/meal</strong> · Preferred window:{" "}
                <strong className="text-ink">{safeParseJson<string[]>(profile.preferredDays, ["Sunday"]).join(", ")}</strong> ·{" "}
                <Link href="/onboarding" className="text-brand font-medium hover:underline">
                  Edit preferences
                </Link>
              </p>
            ) : (
              <Link
                href="/onboarding"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
              >
                Complete your regional food profile <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>

          <form onSubmit={handleSearch} className="w-full lg:w-[440px] shrink-0">
            <label htmlFor="home-dish-search" className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
              Check if a regional dish exists nearby
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-border-strong bg-canvas p-1.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand-soft transition">
              <Search className="h-4 w-4 text-ink-muted ml-2 shrink-0" />
              <input
                id="home-dish-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Try Masor Tenga, Shorshe Ilish, Khar..."
                className="w-full bg-transparent px-1 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
              >
                Search
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
              <span>Quick checks:</span>
              {["Masor Tenga", "Luchi Alur Dom", "Puttu Kadala", "Shorshe Ilish"].map((term) => (
                <Link
                  key={term}
                  href={`/search?q=${encodeURIComponent(term)}`}
                  className="rounded-md bg-muted px-2 py-0.5 text-ink-secondary hover:bg-brand-soft hover:text-brand transition-colors"
                >
                  {term}
                </Link>
              ))}
            </div>
          </form>
        </div>
      </section>

      {/* PRIMARY SECTION: Missing from your local menus */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              Missing from your local menus
            </h2>
            <p className="text-sm text-ink-secondary">
              Preferred dishes not confirmed within 4 km of campus. Counts show simulated campus demand.
            </p>
          </div>
          <Link
            href="/search?q=Masor%20Tenga"
            className="text-sm font-semibold text-brand inline-flex items-center gap-1 hover:underline shrink-0"
          >
            Inspect menu-gap evidence <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {missingDishes.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface p-8 text-center">
            <p className="text-sm text-ink-secondary">
              No missing dishes pinned yet. Choose regional dishes you miss during onboarding or search any dish above.
            </p>
            <Link
              href="/onboarding"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              Personalize food profile
            </Link>
          </div>
        ) : (
          <div
            className={
              missingDishes.length === 4
                ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
                : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
            }
          >
            {missingDishes.map(({ dish }) => {
              const check = dish.availabilityChecks[0];
              const camp = dish.campaigns[0];
              const quote = camp?.quotations[0];
              const displayPrice = quote
                ? `${formatINR(quote.sellingPrice)} quoted`
                : `Est. ${formatINR(dish.estimatedPriceMin)}–${formatINR(dish.estimatedPriceMax)}`;

              return (
                <article
                  key={dish.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition-transform hover:-translate-y-0.5"
                >
                  <div className="relative h-48 w-full bg-muted overflow-hidden">
                    <DishThumbnail src={dish.imageUrl} alt={dish.canonicalName} />
                    <div className="absolute top-3 left-3">
                      <AvailabilityBadge status={check?.status ?? "UNAVAILABLE"} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                      <span className="font-medium text-ink-secondary">{dish.cuisine.name}</span>
                      <DietaryMark type={dish.dietaryType} />
                    </div>
                    <h3 className="mt-1.5 font-serif text-xl font-semibold text-ink">
                      {dish.canonicalName}
                    </h3>
                    <p className="mt-1.5 text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                      {dish.description}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-canvas border border-border p-3 text-xs">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-ink-muted">
                          {quote ? "Partner offer" : "Estimated range"}
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-ink">{displayPrice}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-ink-muted">
                          Demand signal
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-ink">
                          {camp ? `${camp.explicitRequestCount} requested` : "Open to start"}
                        </p>
                      </div>
                    </div>

                    {camp && (
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <StatusPill status={camp.status} />
                        {quote && (
                          <span className="font-mono text-xs font-semibold text-ink-secondary tabular-nums">
                            {camp.confirmedOrderCount}/{quote.minOrderQuantity} confirmed
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-auto pt-4">
                      <Link
                        href={
                          camp
                            ? `/campaigns/${camp.id}`
                            : `/search?q=${encodeURIComponent(dish.canonicalName)}`
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                      >
                        {camp && quote ? "Review offer & confirm" : camp ? "Join demand campaign" : "Request this dish"}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Confirmed Regional Food Batches */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              Upcoming regional food batches
            </h2>
            <p className="text-sm text-ink-secondary">
              Partner kitchens have submitted verified batch quotes. Production unlocks only after break-even is reached.
            </p>
          </div>
        </div>

        {upcomingBatches.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-ink-secondary">
            No active quoted batches right now. Check the Restaurant Partner dashboard to submit a quote.
          </div>
        ) : (
          <div className="space-y-4">
            {upcomingBatches.map((c) => {
              const q = c.activeQuote!;
              const pct = Math.min(100, Math.round((c.confirmedOrderCount / q.minOrderQuantity) * 100));
              const unlocked = c.economics?.isProductionUnlocked ?? c.confirmedOrderCount >= q.minOrderQuantity;

              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card"
                >
                  <div className="flex flex-col lg:flex-row gap-6">
                    <div className="h-36 w-full lg:w-52 shrink-0 overflow-hidden rounded-xl bg-muted">
                      <DishThumbnail src={c.dish.imageUrl} alt={c.dish.canonicalName} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusPill status={c.status} />
                            <span className="text-[11px] font-medium text-ink-muted">
                              Simulated demo batch
                            </span>
                          </div>
                          <h3 className="mt-1.5 font-serif text-xl font-semibold text-ink">
                            {c.title}
                          </h3>
                          <p className="text-xs text-ink-secondary">
                            Partner: <strong className="text-ink">{q.restaurant.name}</strong> ·{" "}
                            <Clock className="inline h-3 w-3 mr-0.5 -mt-0.5" />
                            {c.targetWindowLabel} ({formatDateShort(c.targetWindowDate)})
                          </p>
                        </div>
                        <div className="text-left lg:text-right">
                          <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                            {formatINR(q.sellingPrice)}
                          </p>
                          <p className="text-[11px] text-ink-muted">per meal · final quoted price</p>
                        </div>
                      </div>

                      {/* Confirmed vs Minimum Break-even bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                            {unlocked ? (
                              <Unlock className="h-3.5 w-3.5 text-forest" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-amber" />
                            )}
                            {c.confirmedOrderCount} confirmed of {q.minOrderQuantity} minimum (capacity {q.maxBatchCapacity})
                          </span>
                          <span className="font-mono text-ink-secondary tabular-nums">
                            {c.explicitRequestCount} requests · {c.predictedInterestCount} predicted interest*
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              unlocked ? "bg-forest" : "bg-brand"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-ink-muted">
                          *Predicted interest from food profiles is never counted toward the restaurant&apos;s production threshold.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-ink-secondary">
                          Offer expires {formatDateShort(q.expiresAt)}
                          {c.userConfirmation ? (
                            <span className="ml-2 inline-flex items-center gap-1 font-semibold text-forest">
                              <CheckCircle2 className="h-3.5 w-3.5" /> You confirmed ({c.userConfirmation.quantity})
                            </span>
                          ) : null}
                        </span>
                        <Link
                          href={`/campaigns/${c.id}`}
                          className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90 transition-colors"
                        >
                          {c.userConfirmation ? "Track batch" : "Confirm order"}
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Two-column lower section: Campus Craving + Your Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 space-y-4">
          <h2 className="font-serif text-xl font-semibold text-ink">Your campus is craving</h2>
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface overflow-hidden">
            {campaigns.slice(0, 5).map((c) => (
              <Link
                key={c.id}
                href={`/campaigns/${c.id}`}
                className="flex items-center justify-between gap-4 p-4 hover:bg-canvas transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <DishThumbnail src={c.dish.imageUrl} alt={c.dish.canonicalName} compact />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-ink truncate">{c.dish.canonicalName}</p>
                    <p className="text-xs text-ink-secondary truncate">
                      {c.dish.cuisine.name} · {c.targetWindowLabel}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-muted font-mono whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3 shrink-0" /> {c.explicitRequestCount} req
                      </span>
                      <span>·</span>
                      <span>{c.confirmedOrderCount} conf</span>
                    </div>
                  </div>
                </div>
                <StatusPill status={c.status} />
              </Link>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 space-y-4">
          <h2 className="font-serif text-xl font-semibold text-ink">Your requests & orders</h2>
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            {myTracked.length === 0 ? (
              <p className="text-sm text-ink-secondary">
                You haven&apos;t joined or confirmed any campus campaigns yet.
              </p>
            ) : (
              myTracked.map((c) => (
                <Link
                  key={c.id}
                  href={`/campaigns/${c.id}`}
                  className="block rounded-xl border border-border bg-canvas p-3.5 hover:border-brand transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-ink">{c.dish.canonicalName}</p>
                    <StatusPill status={c.status} />
                  </div>
                  <p className="mt-1 text-xs text-ink-secondary">
                    {c.userConfirmation
                      ? `Confirmed ${c.userConfirmation.quantity} meal at ${formatINR(c.userConfirmation.unitPrice)} (simulated)`
                      : `Requested qty ${c.userRequest?.quantity ?? 1} · Max budget ${formatINR(
                          c.userRequest?.maxPrice ?? 150
                        )}`}
                  </p>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Your favourite dishes nearby */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Your favourite dishes nearby
            </h2>
            <p className="text-sm text-ink-secondary">
              Already available on local menus within campus search scope (simulated Swiggy menu check).
            </p>
          </div>
        </div>
        {nearbyDishes.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-5 text-sm text-ink-secondary">
            None of your pinned favourites matched local menus yet. You can browse all regional dishes in{" "}
            <Link href="/onboarding" className="text-brand font-semibold hover:underline">
              Profile
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {nearbyDishes.map(({ dish }) => {
              const check = dish.availabilityChecks[0];
              return (
                <div
                  key={dish.id}
                  className="flex items-center gap-4 rounded-xl border border-border bg-surface p-4"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <DishThumbnail src={dish.imageUrl} alt={dish.canonicalName} compact />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-forest">
                      <Sparkles className="h-3 w-3" /> Available nearby
                    </div>
                    <p className="font-semibold text-sm text-ink truncate">{dish.canonicalName}</p>
                    <p className="text-xs text-ink-secondary truncate">
                      {check?.matchedRestaurant?.name ?? "Local Kitchen"} ·{" "}
                      <span className="font-mono font-semibold text-ink">
                        {formatINR(check?.matchedPrice ?? dish.estimatedPriceMin)}
                      </span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
