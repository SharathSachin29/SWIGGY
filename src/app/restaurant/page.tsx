"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ChefHat,
  CheckCircle2,
  XCircle,
  Lock,
  Sparkles,
  Truck,
  PackageCheck,
  AlertCircle,
} from "lucide-react";
import {
  DishThumbnail,
  MetricTile,
  StatusPill,
} from "@/components/StatusBadge";
import { ProfitabilityVisualizer } from "@/components/ProfitabilityCalculator";
import { formatDateShort, formatINR, safeParseJson } from "@/lib/utils";

interface Opportunity {
  id: string;
  title: string;
  status: string;
  targetWindowDate: string;
  targetWindowLabel: string;
  minCompatibleBudget: number;
  maxCompatibleBudget: number;
  predictedInterestCount: number;
  explicitRequestCount: number;
  confirmedOrderCount: number;
  avgStudentBudget: number;
  dish: {
    canonicalName: string;
    imageUrl: string;
    allergens: string;
    typicalIngredients: string;
    cuisine: { name: string };
  };
  campus: { name: string; neighborhood: string };
  activeQuote: {
    id: string;
    sellingPrice: number;
    variableCost: number;
    setupCost: number;
    minOrderQuantity: number;
    maxBatchCapacity: number;
    prepTimeMinutes: number;
    expiresAt: string;
    status: string;
    restaurant: { name: string };
  } | null;
  economics: {
    contributionPerMeal: number;
    minOrderQuantity: number;
    batchProfit: number;
    grossFoodSales: number;
    isProductionUnlocked: boolean;
  } | null;
  activeBatch: { id: string; status: string; batchNumber: number } | null;
  matchScore: {
    totalScore: number;
    affordabilityScore: number;
    demandConcentrationScore: number;
    windowAlignmentScore: number;
    restaurantSuitabilityScore: number;
    explanation: string;
  };
}

interface MenuRec {
  id: string;
  completedBatches: number;
  totalConfirmedOrders: number;
  requestConversionRate: number;
  cumulativeProfit: number;
  avgRating: number;
  fulfilmentRate: number;
  repeatPurchaseRate: number;
  meetsAllThresholds: boolean;
  status: string;
  thresholdSnapshotJson: string;
  dish: { canonicalName: string; imageUrl: string; cuisine: { name: string } };
  restaurant: { name: string };
  campus: { neighborhood: string };
}

export default function RestaurantDashboardPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [recommendations, setRecommendations] = useState<MenuRec[]>([]);
  const [summary, setSummary] = useState({
    activeOpportunities: 0,
    totalBatchProfit: 0,
    totalBatchSales: 0,
    eligibleForMenu: 0,
  });
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  // Quotation Calculator form state
  const [sellingPrice, setSellingPrice] = useState(149);
  const [variableCost, setVariableCost] = useState(119);
  const [setupCost, setSetupCost] = useState(600);
  const [maxCapacity, setMaxCapacity] = useState(32);
  const [prepTimeMinutes, setPrepTimeMinutes] = useState(95);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/restaurant/opportunities", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setOpportunities(data.opportunities ?? []);
      setRecommendations(data.recommendations ?? []);
      setSummary(data.summary ?? {});
      if (!selectedId && data.opportunities?.[0]) {
        const first = data.opportunities[0] as Opportunity;
        setSelectedId(first.id);
        if (first.activeQuote) {
          setSellingPrice(first.activeQuote.sellingPrice);
          setVariableCost(first.activeQuote.variableCost);
          setSetupCost(first.activeQuote.setupCost);
          setMaxCapacity(first.activeQuote.maxBatchCapacity);
          setPrepTimeMinutes(first.activeQuote.prepTimeMinutes);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("unlisted:state-changed", handler);
    return () => window.removeEventListener("unlisted:state-changed", handler);
  }, [load]);

  const selected = opportunities.find((o) => o.id === selectedId) ?? opportunities[0] ?? null;

  const selectOpportunity = (o: Opportunity) => {
    setSelectedId(o.id);
    setNotice(null);
    if (o.activeQuote) {
      setSellingPrice(o.activeQuote.sellingPrice);
      setVariableCost(o.activeQuote.variableCost);
      setSetupCost(o.activeQuote.setupCost);
      setMaxCapacity(o.activeQuote.maxBatchCapacity);
      setPrepTimeMinutes(o.activeQuote.prepTimeMinutes);
    } else {
      setSellingPrice(Math.min(o.maxCompatibleBudget, 139));
      setVariableCost(109);
      setSetupCost(540);
      setMaxCapacity(30);
      setPrepTimeMinutes(85);
    }
  };

  const ensurePartnerRoleWarning = (msg: string) => {
    setNotice({ text: msg, tone: "err" });
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
      const res = await fetch(`/api/campaigns/${selected.id}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellingPrice: Number(sellingPrice),
          variableCost: Number(variableCost),
          setupCost: Number(setupCost),
          maxBatchCapacity: Number(maxCapacity),
          prepTimeMinutes: Number(prepTimeMinutes),
          ingredients: safeParseJson<string[]>(selected.dish.typicalIngredients, []),
          allergenDeclaration: safeParseJson<string[]>(selected.dish.allergens, []),
          deliveryWindowLabel: selected.targetWindowLabel,
          deliveryDate: selected.targetWindowDate,
          expiresAt,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        ensurePartnerRoleWarning(json.error || "Quote rejected");
        return;
      }
      setNotice({
        text:
          json.campaignStatus === "QUOTE_ABOVE_BUDGET"
            ? "Quote exceeded campaign student budget — flagged as Quote Above Budget."
            : `Batch quotation published! Break-even set dynamically at ${json.economics.minOrderQuantity} meals.`,
        tone: json.campaignStatus === "QUOTE_ABOVE_BUDGET" ? "err" : "ok",
      });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleBatchAction = async (
    action:
      | "ACCEPT_BATCH"
      | "START_PREPARING"
      | "OUT_FOR_DELIVERY"
      | "MARK_FULFILLED"
      | "REJECT_BATCH"
  ) => {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/campaigns/${selected.id}/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ text: json.error || "Action blocked", tone: "err" });
        return;
      }
      setNotice({
        text: `Batch updated to ${json.campaignStatus.replaceAll("_", " ")}.`,
        tone: "ok",
      });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleMenuDecision = async (recId: string, decision: "APPROVED_FOR_PILOT" | "DECLINED") => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/recommendations/${recId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ text: json.error || "Decision blocked", tone: "err" });
        return;
      }
      setNotice({
        text: `${decision === "APPROVED_FOR_PILOT" ? "Approved as regular menu candidate" : "Declined"}. ${json.liveMenuNotice}`,
        tone: "ok",
      });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-96 rounded-2xl bg-muted animate-pulse" />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">
            East Coast Regional Kitchen · Partner Portal (Simulated)
          </p>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            Batch demand & profitability desk
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Only launch a dish once confirmed orders cover your setup cost. Never guess menu demand again.
          </p>
        </div>
        <p className="text-xs text-ink-muted rounded-lg border border-border bg-surface px-3 py-2">
          Tip: Switch to <strong>Partner Kitchen</strong> role in Demo Mode to submit quotes or advance batches.
        </p>
      </div>

      {/* Top Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="Active demand pools"
          value={String(summary.activeOpportunities)}
          sublabel="Missing campus dishes"
        />
        <MetricTile
          label="Completed batch sales"
          value={formatINR(summary.totalBatchSales)}
          sublabel="Simulated historical + live"
        />
        <MetricTile
          label="Illustrative batch profit"
          value={formatINR(summary.totalBatchProfit, true)}
          tone={summary.totalBatchProfit >= 0 ? "positive" : "negative"}
          sublabel="After variable & setup costs"
        />
        <MetricTile
          label="Menu-eligible dishes"
          value={String(summary.eligibleForMenu)}
          tone="brand"
          sublabel="Passed multi-batch criteria"
        />
      </section>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.tone === "ok"
              ? "border-forest-border bg-forest-soft text-forest"
              : "border-crimson-border bg-crimson-soft text-crimson"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Main Split: Demand Opportunities + Quotation & Fulfilment Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted">
            Aggregated campus demand
          </h2>
          <div className="space-y-3">
            {opportunities.map((o) => {
              const active = selected?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => selectOpportunity(o)}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                    active
                      ? "border-brand bg-brand-soft/40 shadow-card"
                      : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <DishThumbnail src={o.dish.imageUrl} alt={o.dish.canonicalName} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-ink truncate">
                          {o.dish.canonicalName}
                        </p>
                        <span className="font-mono text-xs font-semibold text-brand">
                          {o.matchScore.totalScore}/100 fit
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {o.campus.neighborhood} · {formatDateShort(o.targetWindowDate)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <StatusPill status={o.status} />
                        <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                          {o.explicitRequestCount} req · {o.confirmedOrderCount} conf
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 space-y-5">
          {selected && (
            <>
              <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={selected.status} />
                      <span className="text-xs text-ink-muted">
                        Budget band: {formatINR(selected.minCompatibleBudget)}–
                        {formatINR(selected.maxCompatibleBudget)}
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-serif text-2xl font-semibold text-ink">
                      {selected.dish.canonicalName}
                    </h2>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      {selected.matchScore.explanation}
                    </p>
                  </div>
                  <Link
                    href={`/campaigns/${selected.id}`}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    Open student view →
                  </Link>
                </div>

                {/* Explainable Matching Score */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    { l: "Affordability", v: selected.matchScore.affordabilityScore },
                    { l: "Demand density", v: selected.matchScore.demandConcentrationScore },
                    { l: "Window fit", v: selected.matchScore.windowAlignmentScore },
                    { l: "Kitchen fit", v: selected.matchScore.restaurantSuitabilityScore },
                  ].map((item) => (
                    <div key={item.l} className="rounded-lg bg-canvas border border-border p-2.5">
                      <p className="text-[10px] text-ink-muted uppercase">{item.l}</p>
                      <p className="font-mono font-semibold text-ink">{item.v} / 25</p>
                    </div>
                  ))}
                </div>

                {/* Dynamic Profitability Calculator + Quote Submission */}
                <form onSubmit={handleSubmitQuote} className="space-y-4 border-t border-border pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-ink">
                      Quotation & break-even calculator
                    </h3>
                    <span className="text-[11px] text-ink-muted">
                      Confirmed meals: <strong className="font-mono text-ink">{selected.confirmedOrderCount}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                        Selling price (₹)
                      </label>
                      <input
                        type="number"
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(Number(e.target.value))}
                        className="w-full rounded-lg border border-border-strong bg-canvas px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                        Variable cost (₹)
                      </label>
                      <input
                        type="number"
                        value={variableCost}
                        onChange={(e) => setVariableCost(Number(e.target.value))}
                        className="w-full rounded-lg border border-border-strong bg-canvas px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                        Setup cost (₹)
                      </label>
                      <input
                        type="number"
                        value={setupCost}
                        onChange={(e) => setSetupCost(Number(e.target.value))}
                        className="w-full rounded-lg border border-border-strong bg-canvas px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                        Max capacity
                      </label>
                      <input
                        type="number"
                        value={maxCapacity}
                        onChange={(e) => setMaxCapacity(Number(e.target.value))}
                        className="w-full rounded-lg border border-border-strong bg-canvas px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>

                  <ProfitabilityVisualizer
                    sellingPrice={sellingPrice}
                    variableCost={variableCost}
                    setupCost={setupCost}
                    confirmedQuantity={selected.confirmedOrderCount}
                    maxBatchCapacity={maxCapacity}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                    >
                      {selected.activeQuote ? "Update batch quotation" : "Submit batch quotation"}
                    </button>

                    <div className="flex flex-wrap gap-2">
                      {selected.status === "CONFIRMATION_OPEN" && (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-border bg-amber-soft px-3 py-2 text-xs font-semibold text-amber">
                          <Lock className="h-3.5 w-3.5" /> Locked below break-even
                        </span>
                      )}
                      {selected.status === "THRESHOLD_REACHED" && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleBatchAction("ACCEPT_BATCH")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                          >
                            <CheckCircle2 className="h-4 w-4" /> Accept viable batch
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleBatchAction("REJECT_BATCH")}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-crimson-border bg-crimson-soft px-3 py-2 text-xs font-semibold text-crimson"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Decline
                          </button>
                        </>
                      )}
                      {selected.status === "RESTAURANT_ACCEPTED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleBatchAction("START_PREPARING")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white"
                        >
                          <ChefHat className="h-4 w-4" /> Start preparing
                        </button>
                      )}
                      {selected.status === "PREPARING" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleBatchAction("OUT_FOR_DELIVERY")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white"
                        >
                          <Truck className="h-4 w-4" /> Mark out for delivery
                        </button>
                      )}
                      {selected.status === "OUT_FOR_DELIVERY" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleBatchAction("MARK_FULFILLED")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white"
                        >
                          <PackageCheck className="h-4 w-4" /> Mark fulfilled
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Permanent Menu Discovery Recommendations */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-ink flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-brand" />
            Permanent menu recommendations
          </h2>
          <p className="text-sm text-ink-secondary">
            Dishes are never auto-promoted after a single batch. Proposed pilot rule: ≥3 batches, positive profit, ≥90% fulfilment, ≥25% repeat intent, ≥4.0 rating.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {recommendations.map((rec) => {
            const checks = safeParseJson<
              Array<{ key: string; label: string; actualLabel: string; targetLabel: string; passed: boolean }>
            >(rec.thresholdSnapshotJson, []);

            return (
              <div
                key={rec.id}
                className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                      <DishThumbnail src={rec.dish.imageUrl} alt={rec.dish.canonicalName} />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-ink">
                        {rec.meetsAllThresholds
                          ? `Consider adding ${rec.dish.canonicalName} to your regular menu.`
                          : rec.dish.canonicalName}
                      </h3>
                      <p className="text-xs text-ink-secondary">
                        {rec.restaurant.name} · {rec.campus.neighborhood}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                      rec.status === "APPROVED_FOR_PILOT"
                        ? "bg-forest-soft text-forest border-forest-border"
                        : rec.meetsAllThresholds
                        ? "bg-brand-soft text-brand border-brand-border"
                        : rec.status === "DECLINED"
                        ? "bg-muted text-ink-muted border-border"
                        : "bg-amber-soft text-amber border-amber-border"
                    }`}
                  >
                    {rec.status === "APPROVED_FOR_PILOT"
                      ? "Approved"
                      : rec.meetsAllThresholds
                      ? "Menu ready"
                      : rec.status === "DECLINED"
                      ? "Declined"
                      : `${rec.completedBatches}/3 batches`}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {checks.map((c) => (
                    <div
                      key={c.key}
                      className="flex items-center justify-between rounded-lg bg-canvas border border-border px-3 py-1.5 text-xs"
                    >
                      <span className="flex items-center gap-1.5 text-ink">
                        {c.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-forest" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-amber" />
                        )}
                        {c.label}
                      </span>
                      <span className="font-mono text-ink-secondary">
                        <strong className={c.passed ? "text-forest" : "text-ink"}>
                          {c.actualLabel}
                        </strong>{" "}
                        / {c.targetLabel}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-ink-muted">
                    Multi-batch cumulative totals · Live Swiggy menus untouched
                  </span>
                  {rec.status === "APPROVED_FOR_PILOT" ? (
                    <span className="text-xs font-semibold text-forest">
                      Approved for pilot listing
                    </span>
                  ) : rec.status === "DECLINED" ? (
                    <span className="text-xs font-semibold text-ink-muted">Declined</span>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy || !rec.meetsAllThresholds}
                        onClick={() => handleMenuDecision(rec.id, "APPROVED_FOR_PILOT")}
                        className="rounded-lg bg-forest px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        Approve listing
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleMenuDecision(rec.id, "DECLINED")}
                        className="rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-secondary"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
