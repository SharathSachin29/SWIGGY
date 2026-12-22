"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Star,
  XCircle,
  ShieldCheck,
  ChefHat,
  Truck,
  PackageCheck,
} from "lucide-react";
import {
  DietaryMark,
  DishThumbnail,
  StatusPill,
} from "@/components/StatusBadge";
import { LifecycleStepper } from "@/components/LifecycleStepper";
import { ProfitabilityVisualizer } from "@/components/ProfitabilityCalculator";
import { formatDateShort, formatDateTime, formatINR, safeParseJson } from "@/lib/utils";
import { FAILURE_STATUSES, type CampaignStatus } from "@/lib/domain/constants";

interface CampaignDetailPayload {
  campaign: {
    id: string;
    title: string;
    status: string;
    targetWindowDate: string;
    targetWindowLabel: string;
    minCompatibleBudget: number;
    maxCompatibleBudget: number;
    dietaryRequirement: string;
    predictedInterestCount: number;
    explicitRequestCount: number;
    confirmedOrderCount: number;
    isSimulated: boolean;
    failureReason: string | null;
    failureExplanation: string | null;
    dish: {
      id: string;
      canonicalName: string;
      description: string;
      dietaryType: string;
      imageUrl: string;
      typicalIngredients: string;
      allergens: string;
      cuisine: { name: string };
    };
    campus: { name: string; city: string; neighborhood: string };
    feedbacks: Array<{
      id: string;
      rating: number;
      wouldOrderAgain: boolean;
      comment: string;
      pricePerception: string;
      user: { name: string };
    }>;
  };
  activeQuote: {
    id: string;
    sellingPrice: number;
    variableCost: number;
    setupCost: number;
    contributionPerMeal: number;
    minOrderQuantity: number;
    maxBatchCapacity: number;
    prepTimeMinutes: number;
    allergenDeclaration: string;
    deliveryWindowLabel: string;
    deliveryDate: string;
    expiresAt: string;
    status: string;
    restaurant: { name: string; neighborhood: string; rating: number };
  } | null;
  economics: {
    confirmedQuantity: number;
    minOrderQuantity: number;
    breakEvenQuantity: number;
    grossFoodSales: number;
    totalVariableCost: number;
    batchProfit: number;
    isProductionUnlocked: boolean;
    mealsToBreakEven: number;
  } | null;
  availabilityCheck: {
    status: string;
    searchScopeLabel: string;
    sourceMode: string;
    evidenceJson: string;
  } | null;
  menuRecommendation: {
    id: string;
    completedBatches: number;
    meetsAllThresholds: boolean;
    status: string;
    cumulativeProfit: number;
    fulfilmentRate: number;
    repeatPurchaseRate: number;
  } | null;
  userConfirmation: {
    id: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    status: string;
  } | null;
  activeBatch: {
    id: string;
    batchNumber: number;
    status: string;
    confirmedQuantity: number;
    grossFoodSales: number;
    totalVariableCost: number;
    setupCost: number;
    netBatchProfit: number;
    events: Array<{
      id: string;
      status: string;
      note: string;
      actorName: string;
      createdAt: string;
    }>;
  } | null;
  userFeedback: { rating: number; wouldOrderAgain: boolean; comment: string } | null;
  studentBudget: number;
}

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id;

  const [data, setData] = useState<CampaignDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [busy, setBusy] = useState(false);

  // Confirm form
  const [confirmQty, setConfirmQty] = useState(1);

  // Feedback form
  const [rating, setRating] = useState(5);
  const [wouldOrderAgain, setWouldOrderAgain] = useState(true);
  const [pricePerception, setPricePerception] = useState<"GREAT_VALUE" | "FAIR" | "HIGH">("FAIR");
  const [comment, setComment] = useState("");

  const load = useCallback(async () => {
    if (!campaignId) return;
    try {
      setError(null);
      const res = await fetch(`/api/campaigns/${campaignId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Campaign not found.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load campaign");
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("unlisted:state-changed", handler);
    return () => window.removeEventListener("unlisted:state-changed", handler);
  }, [load]);

  const handleConfirm = async () => {
    if (!data?.activeQuote) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/campaigns/${data.campaign.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: confirmQty,
          maxBudget: data.studentBudget,
          quotationId: data.activeQuote.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Confirmation failed");
      setActionMsg({
        text: `Order confirmed (simulated). ${json.simulatedPaymentNotice}`,
        tone: "ok",
      });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      await load();
    } catch (err) {
      setActionMsg({
        text: err instanceof Error ? err.message : "Confirmation failed",
        tone: "err",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!data) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/campaigns/${data.campaign.id}/confirm`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cancellation failed");
      setActionMsg({ text: json.message, tone: "ok" });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      await load();
    } catch (err) {
      setActionMsg({
        text: err instanceof Error ? err.message : "Cancellation failed",
        tone: "err",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/campaigns/${data.campaign.id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, wouldOrderAgain, pricePerception, comment }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save feedback");
      setActionMsg({
        text: json.menuRecommendation?.meetsAllThresholds
          ? "Feedback recorded! This dish now meets all proposed pilot thresholds for permanent menu review."
          : "Thank you — feedback recorded and menu eligibility metrics updated.",
        tone: "ok",
      });
      window.dispatchEvent(new Event("unlisted:state-changed"));
      await load();
    } catch (err) {
      setActionMsg({
        text: err instanceof Error ? err.message : "Feedback failed",
        tone: "err",
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-96 rounded-2xl bg-muted animate-pulse" />;
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-crimson-border bg-crimson-soft p-6 text-crimson space-y-3">
        <p className="font-semibold">{error || "Campaign not found"}</p>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink underline">
          <ArrowLeft className="h-4 w-4" /> Back to discover
        </Link>
      </div>
    );
  }

  const { campaign, activeQuote, userConfirmation, activeBatch } = data;
  const isFailure = FAILURE_STATUSES.includes(campaign.status as CampaignStatus);
  const allergens = safeParseJson<string[]>(campaign.dish.allergens, []);
  const canConfirm =
    Boolean(activeQuote) &&
    ["CONFIRMATION_OPEN", "THRESHOLD_REACHED"].includes(campaign.status) &&
    !userConfirmation;
  const canCancel =
    Boolean(userConfirmation) &&
    ["CONFIRMATION_OPEN", "THRESHOLD_REACHED", "RESTAURANT_ACCEPTED"].includes(campaign.status);
  const canFeedback = activeBatch?.status === "FULFILLED";

  return (
    <div className="space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to campus feed
      </Link>

      {/* Campaign Header */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="h-52 w-full lg:w-72 shrink-0 overflow-hidden rounded-xl bg-muted">
            <DishThumbnail src={campaign.dish.imageUrl} alt={campaign.dish.canonicalName} />
          </div>
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={campaign.status} />
              <DietaryMark type={campaign.dietaryRequirement} />
              {campaign.isSimulated && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                  Simulated campus data
                </span>
              )}
            </div>
            <h1 className="font-serif text-3xl font-semibold text-ink">{campaign.title}</h1>
            <p className="text-sm text-ink-secondary leading-relaxed">{campaign.dish.description}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-brand" />
                {campaign.targetWindowLabel} ({formatDateShort(campaign.targetWindowDate)})
              </span>
              <span>
                Compatible budget:{" "}
                <strong className="font-mono text-ink">
                  {formatINR(campaign.minCompatibleBudget)}–{formatINR(campaign.maxCompatibleBudget)}
                </strong>
              </span>
              {allergens.length > 0 && (
                <span>
                  Allergens: <strong className="text-ink">{allergens.join(", ")}</strong>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Full Lifecycle Stepper */}
        <div className="border-t border-border pt-4">
          <LifecycleStepper status={campaign.status} />
        </div>

        {/* Failure explanation banner */}
        {isFailure && (
          <div className="rounded-xl border border-crimson-border bg-crimson-soft p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-crimson shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-crimson">
                {campaign.failureReason || "Campaign did not proceed to fulfilment."}
              </p>
              <p className="text-xs text-crimson/90">
                {campaign.failureExplanation ||
                  "No simulated orders were charged. Students may re-pool into a future compatible delivery window."}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Three Separate Demand Levels */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            1. Predicted interest
          </p>
          <p className="mt-1 font-mono text-3xl font-bold text-ink-secondary tabular-nums">
            {campaign.predictedInterestCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            From regional profiles · Never counts toward batch minimum
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            2. Explicit student requests
          </p>
          <p className="mt-1 font-mono text-3xl font-bold text-brand tabular-nums">
            {campaign.explicitRequestCount}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Compatible budget & window requests pooled
          </p>
        </div>
        <div className="rounded-xl border border-forest-border bg-forest-soft/50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-forest">
            3. Confirmed purchase commitments
          </p>
          <p className="mt-1 font-mono text-3xl font-bold text-forest tabular-nums">
            {campaign.confirmedOrderCount}
            {activeQuote ? (
              <span className="text-base font-medium text-ink-muted">
                {" "}
                / {activeQuote.minOrderQuantity} min
              </span>
            ) : null}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Only these unlock restaurant kitchen production
          </p>
        </div>
      </section>

      {actionMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            actionMsg.tone === "ok"
              ? "border-forest-border bg-forest-soft text-forest"
              : "border-crimson-border bg-crimson-soft text-crimson"
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* Restaurant Offer + Confirm Order + Economics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Student order confirmation
            </h2>

            {!activeQuote ? (
              <div className="rounded-xl bg-canvas border border-border p-4 text-sm text-ink-secondary">
                Awaiting a partner restaurant quotation. Switch to{" "}
                <Link href="/restaurant" className="text-brand font-semibold underline">
                  Restaurant Dashboard
                </Link>{" "}
                to submit a viable batch quote.
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-border bg-canvas p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Partner kitchen</span>
                    <strong className="text-ink">{activeQuote.restaurant.name}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Quoted meal price</span>
                    <strong className="font-mono text-lg text-ink">
                      {formatINR(activeQuote.sellingPrice)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Your profile budget</span>
                    <span className="font-mono text-ink-secondary">
                      {formatINR(data.studentBudget)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Prep time / expiry</span>
                    <span className="text-xs text-ink-secondary">
                      {activeQuote.prepTimeMinutes} min · {formatDateShort(activeQuote.expiresAt)}
                    </span>
                  </div>
                </div>

                {userConfirmation ? (
                  <div className="rounded-xl border border-forest-border bg-forest-soft p-4 space-y-2">
                    <p className="text-sm font-semibold text-forest flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Confirmed ({userConfirmation.quantity} meal ×{" "}
                      {formatINR(userConfirmation.unitPrice)})
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Status: <strong>{userConfirmation.status}</strong> · Simulated order only, ₹0 real money charged.
                    </p>
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCancel}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-crimson-border bg-surface px-3 py-1.5 text-xs font-semibold text-crimson hover:bg-crimson-soft"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel confirmation
                      </button>
                    )}
                  </div>
                ) : canConfirm ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-semibold text-ink">Quantity:</label>
                      <select
                        value={confirmQty}
                        onChange={(e) => setConfirmQty(Number(e.target.value))}
                        className="rounded-lg border border-border-strong bg-canvas px-3 py-1.5 text-sm font-mono"
                      >
                        {[1, 2, 3].map((n) => (
                          <option key={n} value={n}>
                            {n} ({formatINR(n * activeQuote.sellingPrice)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirm}
                      className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                    >
                      {busy
                        ? "Confirming..."
                        : `Confirm order at ${formatINR(confirmQty * activeQuote.sellingPrice)} (Simulated)`}
                    </button>
                    <p className="text-[11px] text-ink-muted flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-forest shrink-0" />
                      Only charged if batch reaches {activeQuote.minOrderQuantity} minimum meals. No real payment initiated.
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted italic">
                    Confirmations are closed for this campaign status ({campaign.status}).
                  </p>
                )}
              </>
            )}
          </section>

          {/* Batch Tracking Timeline */}
          {activeBatch && (
            <section className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-3">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Batch #{activeBatch.batchNumber} tracking
              </h2>
              <div className="space-y-3">
                {activeBatch.events.map((ev) => {
                  const Icon =
                    ev.status === "PREPARING"
                      ? ChefHat
                      : ev.status === "OUT_FOR_DELIVERY"
                      ? Truck
                      : ev.status === "FULFILLED"
                      ? PackageCheck
                      : CheckCircle2;
                  return (
                    <div key={ev.id} className="flex items-start gap-3 text-xs">
                      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <p className="font-semibold text-ink">
                          {ev.status.replaceAll("_", " ")} ·{" "}
                          <span className="font-normal text-ink-muted">
                            {formatDateTime(ev.createdAt)}
                          </span>
                        </p>
                        <p className="text-ink-secondary mt-0.5">{ev.note}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Live Shared Economics Panel */}
        <div className="lg:col-span-7 space-y-5">
          {activeQuote && (
            <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card space-y-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Live batch economics (shared state)
                </h2>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Updates instantaneously as students confirm orders. Mirrors the Restaurant Partner Dashboard.
                </p>
              </div>
              <ProfitabilityVisualizer
                sellingPrice={activeQuote.sellingPrice}
                variableCost={activeQuote.variableCost}
                setupCost={activeQuote.setupCost}
                confirmedQuantity={campaign.confirmedOrderCount}
                maxBatchCapacity={activeQuote.maxBatchCapacity}
                minOrderQuantityOverride={activeQuote.minOrderQuantity}
              />
            </section>
          )}

          {/* Post-fulfilment Feedback & Repeat Ordering */}
          <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Meal feedback & repeat demand
            </h2>
            {canFeedback ? (
              <form onSubmit={handleFeedback} className="space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="p-1"
                        aria-label={`Rate ${n} stars`}
                      >
                        <Star
                          className={`h-5 w-5 ${
                            n <= rating ? "fill-brand text-brand" : "text-border-strong"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={wouldOrderAgain}
                      onChange={(e) => setWouldOrderAgain(e.target.checked)}
                      className="accent-[#FC5A1C]"
                    />
                    Would order this dish again
                  </label>
                  <select
                    value={pricePerception}
                    onChange={(e) =>
                      setPricePerception(e.target.value as "GREAT_VALUE" | "FAIR" | "HIGH")
                    }
                    className="rounded-lg border border-border bg-canvas px-2.5 py-1 text-xs"
                  >
                    <option value="GREAT_VALUE">Great value</option>
                    <option value="FAIR">Fair price</option>
                    <option value="HIGH">Feels expensive</option>
                  </select>
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={2}
                  placeholder="How authentic was the taste and packaging?"
                  className="w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90"
                >
                  {data.userFeedback ? "Update feedback" : "Submit feedback"}
                </button>
              </form>
            ) : (
              <p className="text-xs text-ink-secondary">
                Feedback opens automatically after the restaurant marks the batch as fulfilled. Use the Demo Mode panel to simulate fulfilment if presenting quickly.
              </p>
            )}

            {campaign.feedbacks.length > 0 && (
              <div className="border-t border-border pt-3 space-y-2">
                {campaign.feedbacks.slice(0, 4).map((f) => (
                  <div key={f.id} className="rounded-lg bg-canvas p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">{f.user.name}</span>
                      <span className="font-mono text-brand">{"★".repeat(f.rating)}</span>
                    </div>
                    {f.comment && <p className="mt-1 text-ink-secondary">{f.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
