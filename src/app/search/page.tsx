"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  MapPin,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import {
  AvailabilityBadge,
  DietaryMark,
  DishThumbnail,
  StatusPill,
} from "@/components/StatusBadge";
import { McpInspectorPanel, type McpCallLog } from "@/components/McpPanel";
import { formatINR } from "@/lib/utils";
import { MEAL_WINDOWS } from "@/lib/india-locations";

interface SearchResultPayload {
  query: string;
  campus: { id: string; name: string; city: string; searchRadiusKm: number };
  matchedDish: {
    id: string;
    canonicalName: string;
    description: string;
    dietaryType: string;
    imageUrl: string;
    estimatedPriceMin: number;
    estimatedPriceMax: number;
    cuisine: { name: string };
    aliases: Array<{ alias: string }>;
  } | null;
  matchConfidence: number;
  classification: {
    status: "AVAILABLE" | "UNAVAILABLE" | "UNCERTAIN";
    confidenceScore: number;
    matchedItem: { restaurantName: string; dishName: string; price: number } | null;
    partialMatches: Array<{ restaurantName: string; dishName: string; price: number; score: number }>;
    reason: string;
  };
  searchScopeLabel: string;
  queriesExecuted: string[];
  restaurantsChecked: number;
  totalMenuItemsInspected: number;
  sourceMode: string;
  mcpCalls: McpCallLog[];
  existingCampaign: {
    id: string;
    title: string;
    status: string;
    explicitRequestCount: number;
    confirmedOrderCount: number;
    minCompatibleBudget: number;
    maxCompatibleBudget: number;
    targetWindowDate: string;
    targetWindowLabel: string;
    quotations: Array<{ sellingPrice: number; minOrderQuantity: number; restaurant: { name: string } }>;
  } | null;
}

function nextSundayDate(): string {
  const d = new Date();
  const diff = d.getDay() === 0 ? 7 : 7 - d.getDay();
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "Masor Tenga";
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string; city: string }>>([]);
  const [campusId, setCampusId] = useState(searchParams.get("campusId") || "");
  const [result, setResult] = useState<SearchResultPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Request form state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [qty, setQty] = useState(1);
  const [maxPrice, setMaxPrice] = useState(150);
  const [preferredDate, setPreferredDate] = useState(nextSundayDate());
  const [preferredWindow, setPreferredWindow] = useState(MEAL_WINDOWS[1]);
  const [dietaryReq, setDietaryReq] = useState<"VEG" | "NON_VEG" | "EGGETARIAN">("NON_VEG");
  const [prepNotes, setPrepNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  useEffect(() => {
    fetch("/api/bootstrap")
      .then((r) => r.json())
      .then((d) => {
        const list = d.campuses ?? [];
        setCampuses(list);
        if (!campusId && list.length > 0) {
          const chennai = list.find((c: { city: string }) => c.city === "Chennai");
          setCampusId((chennai ?? list[0]).id);
        }
      });
  }, [campusId]);

  const executeSearch = useCallback(async (q: string, cId?: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    setSubmitFeedback(null);
    try {
      const url = `/api/search?q=${encodeURIComponent(q.trim())}${
        cId ? `&campusId=${encodeURIComponent(cId)}` : ""
      }`;
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setResult(data);
      if (data.matchedDish?.dietaryType) {
        setDietaryReq(data.matchedDish.dietaryType);
      }
      if (data.classification.status !== "AVAILABLE") {
        setShowRequestForm(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    executeSearch(initialQuery, campusId || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(queryInput, campusId || undefined);
  };

  const submitDishRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result?.matchedDish) return;
    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishId: result.matchedDish.id,
          campusId: result.campus.id,
          campaignId: result.existingCampaign?.id,
          quantity: qty,
          maxPrice,
          preferredDate,
          preferredWindow,
          dietaryRequirement: dietaryReq,
          prepNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setSubmitFeedback({ text: data.message, tone: "ok" });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      if (data.campaignId) {
        setTimeout(() => router.push(`/campaigns/${data.campaignId}`), 650);
      }
    } catch (err) {
      setSubmitFeedback({
        text: err instanceof Error ? err.message : "Request failed",
        tone: "err",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card space-y-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
            Local menu gap search
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Normalizes dish spellings & aliases, checks nearby menus through the Swiggy MCP adapter, and records evidence before claiming unavailability.
          </p>
        </div>

        <form onSubmit={onSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 flex items-center gap-2 rounded-xl border border-border-strong bg-canvas px-3">
            <Search className="h-4 w-4 text-ink-muted shrink-0" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search any regional dish (e.g. Maasor Tenga, Puttu...)"
              className="w-full bg-transparent py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div className="sm:col-span-4 flex items-center gap-2 rounded-xl border border-border-strong bg-canvas px-3">
            <MapPin className="h-4 w-4 text-brand shrink-0" />
            <select
              value={campusId}
              onChange={(e) => setCampusId(e.target.value)}
              className="w-full bg-transparent py-2.5 text-sm focus:outline-none"
            >
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="sm:col-span-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {loading ? "Checking..." : "Search"}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
          <span>Try:</span>
          {[
            "Masor Tenga",
            "Maasor Tenga",
            "Assamese Fish Curry",
            "Khar",
            "Til Pitha",
            "Luchi Alur Dom",
            "Puttu Kadala",
            "Kothu Parotta",
            "Shorshe Ilish",
          ].map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setQueryInput(term);
                executeSearch(term, campusId || undefined);
              }}
              className="rounded-md bg-muted px-2.5 py-1 text-ink-secondary hover:bg-brand-soft hover:text-brand transition-colors"
            >
              {term}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-crimson-border bg-crimson-soft p-4 text-sm text-crimson">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {/* Primary Availability Result Card */}
          <section className="rounded-2xl border border-border bg-surface p-6 shadow-card space-y-5">
            <div className="flex flex-col md:flex-row gap-6">
              {result.matchedDish && (
                <div className="h-44 w-full md:w-60 shrink-0 overflow-hidden rounded-xl bg-muted">
                  <DishThumbnail
                    src={result.matchedDish.imageUrl}
                    alt={result.matchedDish.canonicalName}
                  />
                </div>
              )}

              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <AvailabilityBadge status={result.classification.status} />
                  <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                    {result.sourceMode === "LIVE_MCP" ? "LIVE MCP" : "SIMULATED FIXTURES"}
                  </span>
                </div>

                {result.classification.status === "UNAVAILABLE" && (
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Can&apos;t find {result.matchedDish?.canonicalName ?? result.query} nearby? Request it with other students.
                  </h2>
                )}
                {result.classification.status === "AVAILABLE" && (
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Good news — {result.matchedDish?.canonicalName ?? result.query} is already available nearby.
                  </h2>
                )}
                {result.classification.status === "UNCERTAIN" && (
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Availability for {result.matchedDish?.canonicalName ?? result.query} is uncertain.
                  </h2>
                )}

                {result.matchedDish && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
                    <span className="font-semibold text-ink">{result.matchedDish.cuisine.name}</span>
                    <span>·</span>
                    <DietaryMark type={result.matchedDish.dietaryType} />
                    <span>·</span>
                    <span>
                      Aliases checked:{" "}
                      {result.matchedDish.aliases.slice(0, 3).map((a) => a.alias).join(", ")}
                    </span>
                  </div>
                )}

                <p className="text-sm text-ink-secondary leading-relaxed">
                  {result.classification.reason}
                </p>

                {/* Evidence Box */}
                <div className="rounded-xl border border-border bg-canvas p-3.5 text-xs text-ink-secondary space-y-1">
                  <p className="font-semibold text-ink flex items-center gap-1.5">
                    {result.classification.status === "AVAILABLE" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-forest" />
                    ) : result.classification.status === "UNCERTAIN" ? (
                      <HelpCircle className="h-3.5 w-3.5 text-amber" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-crimson" />
                    )}
                    Search scope & evidence
                  </p>
                  <p>Scope: {result.searchScopeLabel}</p>
                  <p className="font-mono text-[11px] text-ink-muted">
                    Queries executed ({result.queriesExecuted.length}): {result.queriesExecuted.join(" · ")} · Menus checked: {result.restaurantsChecked} ({result.totalMenuItemsInspected} items inspected)
                  </p>
                </div>

                {/* Partial matches if uncertain */}
                {result.classification.partialMatches.length > 0 &&
                  result.classification.status !== "AVAILABLE" && (
                    <div className="rounded-xl border border-amber-border bg-amber-soft/60 p-3 text-xs">
                      <p className="font-semibold text-amber">
                        {result.classification.status === "UNCERTAIN"
                          ? "Possible similar dishes found (verify manually):"
                          : "Related menu items checked (not an exact match):"}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-ink-secondary">
                        {result.classification.partialMatches.slice(0, 3).map((m, idx) => (
                          <li key={idx}>
                            {m.dishName} at <strong>{m.restaurantName}</strong> ({formatINR(m.price)}) — similarity{" "}
                            {Math.round(m.score * 100)}%
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {/* Existing Campaign Callout */}
                {result.classification.status !== "AVAILABLE" && result.existingCampaign && (
                  <div className="rounded-xl border border-brand-border bg-brand-soft p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusPill status={result.existingCampaign.status} />
                        <span className="text-xs font-semibold text-brand">
                          Compatible campaign found
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-ink">
                        {result.existingCampaign.title}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {result.existingCampaign.explicitRequestCount} requests ·{" "}
                        {result.existingCampaign.confirmedOrderCount} confirmed · Budget{" "}
                        {formatINR(result.existingCampaign.minCompatibleBudget)}–
                        {formatINR(result.existingCampaign.maxCompatibleBudget)}
                      </p>
                    </div>
                    <Link
                      href={`/campaigns/${result.existingCampaign.id}`}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
                    >
                      Open campaign <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                )}

                {/* Request This Dish Action */}
                {result.classification.status !== "AVAILABLE" && result.matchedDish && (
                  <div className="pt-1 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setShowRequestForm((s) => !s)}
                      className="rounded-xl border border-ink bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink/90"
                    >
                      {result.existingCampaign
                        ? "Join with my request details"
                        : "Request this dish"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Request Form Drawer Inline */}
            {showRequestForm && result.matchedDish && (
              <form
                onSubmit={submitDishRequest}
                className="border-t border-border pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div className="sm:col-span-2 lg:col-span-3">
                  <h3 className="text-sm font-bold text-ink">
                    Submit dish request: {result.matchedDish.canonicalName}
                  </h3>
                  <p className="text-xs text-ink-secondary">
                    We check budget, delivery window, campus, and diet before combining your request with others.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Maximum price (₹)</label>
                  <input
                    type="number"
                    min={60}
                    max={800}
                    required
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Preferred date</label>
                  <input
                    type="date"
                    required
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    required
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Delivery window</label>
                  <select
                    value={preferredWindow}
                    onChange={(e) => setPreferredWindow(e.target.value)}
                    className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm"
                  >
                    {MEAL_WINDOWS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Dietary requirement</label>
                  <select
                    value={dietaryReq}
                    onChange={(e) => setDietaryReq(e.target.value as "VEG" | "NON_VEG" | "EGGETARIAN")}
                    className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm"
                  >
                    <option value="NON_VEG">Non-veg</option>
                    <option value="EGGETARIAN">Eggetarian</option>
                    <option value="VEG">Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Prep note (optional)</label>
                  <input
                    type="text"
                    value={prepNotes}
                    onChange={(e) => setPrepNotes(e.target.value)}
                    placeholder="Mild spice, extra lime..."
                    className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm"
                  />
                </div>

                {submitFeedback && (
                  <div
                    className={`sm:col-span-2 lg:col-span-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      submitFeedback.tone === "ok"
                        ? "border-forest-border bg-forest-soft text-forest"
                        : "border-crimson-border bg-crimson-soft text-crimson"
                    }`}
                  >
                    {submitFeedback.text}
                  </div>
                )}

                <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    {submitting ? "Submitting..." : "Submit compatible request"}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Discreet Developer MCP Inspector */}
          <McpInspectorPanel mode={result.sourceMode} calls={result.mcpCalls} />
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-2xl bg-muted animate-pulse" />}>
      <SearchContent />
    </Suspense>
  );
}
