"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { Info, CheckCircle2, AlertCircle } from "lucide-react";
import { MetricTile, StatusPill } from "@/components/StatusBadge";
import { McpInspectorPanel } from "@/components/McpPanel";
import { formatINR } from "@/lib/utils";

interface OpsOverview {
  isSimulatedDemo: boolean;
  kpis: {
    unmetSearches: number;
    activeCampaigns: number;
    activeQuotes: number;
    confirmedOrders: number;
    fulfilledBatches: number;
    fulfilledMeals: number;
    totalGrossFoodSales: number;
    totalBatchProfit: number;
    repeatPurchaseRate: number;
    requestToOrderConversion: number;
    avgRating: number;
    eligibleMenuAdditions: number;
  };
  funnel: Array<{ stage: string; value: number; note: string }>;
  clusters: Array<{
    dishName: string;
    cuisine: string;
    campus: string;
    searches: number;
    explicitRequests: number;
    confirmedOrders: number;
    predictedInterest: number;
    status: string;
  }>;
  restaurantPerf: Array<{
    id: string;
    name: string;
    neighborhood: string;
    rating: number;
    completedBatches: number;
    fulfilmentRate: number;
    grossFoodSales: number;
    netBatchProfit: number;
    mealsServed: number;
  }>;
  recommendations: Array<{
    id: string;
    completedBatches: number;
    cumulativeProfit: number;
    fulfilmentRate: number;
    repeatPurchaseRate: number;
    meetsAllThresholds: boolean;
    status: string;
    dish: { canonicalName: string };
    restaurant: { name: string };
  }>;
  incrementality: {
    label: string;
    fulfilledMeals: number;
    incrementalOrders: number;
    substitutionOrders: number;
    incrementalSharePercent: number;
  };
  modelledScenario: {
    campusCatchments: number;
    batchesPerMonthPerCampus: number;
    mealsPerBatch: number;
    pricePerMeal: number;
    monthlyOrders: number;
    monthlyGrossFoodSales: number;
    disclaimer: string;
  };
  mcpStatus: {
    mode: string;
    endpoint: string;
  };
  mcpRecords: Array<{
    toolName: string;
    mode: string;
    responseStatus: string;
    outcomeSummary: string;
    durationMs: number;
    sanitizedParamsJson: string;
  }>;
}

const FUNNEL_COLORS = ["#7D756B", "#E07A3F", "#FC5A1C", "#2E7D5B", "#1F6E4A", "#155438"];

export default function OperationsDashboardPage() {
  const [data, setData] = useState<OpsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/operations/overview", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("unlisted:state-changed", handler);
    return () => window.removeEventListener("unlisted:state-changed", handler);
  }, [load]);

  if (loading || !data) {
    return <div className="h-96 rounded-2xl bg-muted animate-pulse" />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">
            Swiggy Internal View · Demand-to-Supply Intelligence
          </p>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            Unlisted Marketplace Operations
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Turns unmet searches into viable campus batches, partner profit, and evidence-backed permanent menu listings.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-border bg-amber-soft px-3 py-1.5 text-xs font-semibold text-amber shrink-0">
          <Info className="h-3.5 w-3.5" /> Simulated demonstration data
        </span>
      </div>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricTile label="Unmet searches" value={String(data.kpis.unmetSearches)} />
        <MetricTile label="Active campaigns" value={String(data.kpis.activeCampaigns)} />
        <MetricTile
          label="Confirmed orders"
          value={String(data.kpis.confirmedOrders)}
          tone="brand"
        />
        <MetricTile
          label="Req → Order conv."
          value={`${data.kpis.requestToOrderConversion}%`}
        />
        <MetricTile
          label="Partner profit"
          value={formatINR(data.kpis.totalBatchProfit, true)}
          tone={data.kpis.totalBatchProfit >= 0 ? "positive" : "negative"}
        />
        <MetricTile
          label="Menu eligible"
          value={String(data.kpis.eligibleMenuAdditions)}
          tone="positive"
        />
      </section>

      {/* Demand-to-Supply Funnel + Incrementality */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-card space-y-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Demand-to-supply funnel
            </h2>
            <p className="text-xs text-ink-secondary">
              Tracks conversion from unmet regional search to fulfilled repeat orders (live SQLite state).
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.funnel}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#7D756B" }} />
                <YAxis
                  dataKey="stage"
                  type="category"
                  width={136}
                  tick={{ fontSize: 11, fill: "#1A1816" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid #E6DFD3",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {data.funnel.map((entry, index) => (
                    <Cell key={entry.stage} fill={FUNNEL_COLORS[index % FUNNEL_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 space-y-5">
          {/* Incremental vs Substitution */}
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-3">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Incremental order split
            </h2>
            <p className="text-xs text-ink-secondary">{data.incrementality.label}</p>
            <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="bg-forest h-full"
                style={{ width: `${data.incrementality.incrementalSharePercent}%` }}
              />
              <div
                className="bg-amber/60 h-full"
                style={{ width: `${100 - data.incrementality.incrementalSharePercent}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-forest-soft border border-forest-border p-3">
                <p className="text-forest font-semibold">Est. net incremental</p>
                <p className="font-mono text-lg font-bold text-forest mt-0.5">
                  {data.incrementality.incrementalOrders} meals
                </p>
                <p className="text-[11px] text-ink-secondary">
                  {data.incrementality.incrementalSharePercent}% new demand
                </p>
              </div>
              <div className="rounded-lg bg-amber-soft border border-amber-border p-3">
                <p className="text-amber font-semibold">Est. substitution</p>
                <p className="font-mono text-lg font-bold text-amber mt-0.5">
                  {data.incrementality.substitutionOrders} meals
                </p>
                <p className="text-[11px] text-ink-secondary">
                  Replaced existing orders
                </p>
              </div>
            </div>
          </div>

          {/* Modelled Expansion Scenario */}
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Modelled expansion scenario
              </h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                NOT MEASURED
              </span>
            </div>
            <p className="font-mono text-xs text-ink-secondary">
              {data.modelledScenario.campusCatchments} campuses × {data.modelledScenario.batchesPerMonthPerCampus} batches/mo × {data.modelledScenario.mealsPerBatch} meals
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl bg-canvas border border-border p-3">
                <p className="text-[10px] uppercase text-ink-muted">Monthly orders</p>
                <p className="font-mono text-xl font-bold text-ink tabular-nums">
                  {data.modelledScenario.monthlyOrders.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl bg-canvas border border-border p-3">
                <p className="text-[10px] uppercase text-ink-muted">Gross food sales</p>
                <p className="font-mono text-xl font-bold text-brand tabular-nums">
                  {formatINR(data.modelledScenario.monthlyGrossFoodSales)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-ink-muted leading-snug">
              {data.modelledScenario.disclaimer}
            </p>
          </div>
        </section>
      </div>

      {/* Campus Demand Clusters Table */}
      <section className="rounded-2xl border border-border bg-surface overflow-hidden shadow-card">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Demand clusters by campus & dish
            </h2>
            <p className="text-xs text-ink-secondary">
              Predicted interest is tracked separately from explicit requests and confirmed orders.
            </p>
          </div>
          <Link href="/restaurant" className="text-xs font-semibold text-brand hover:underline">
            Partner desk →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-canvas text-[11px] uppercase tracking-wider text-ink-muted border-b border-border">
              <tr>
                <th className="px-5 py-3">Dish</th>
                <th className="px-4 py-3">Campus</th>
                <th className="px-4 py-3 text-right">Unmet searches</th>
                <th className="px-4 py-3 text-right">Predicted*</th>
                <th className="px-4 py-3 text-right">Requested</th>
                <th className="px-4 py-3 text-right">Confirmed</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.clusters.map((cl) => (
                <tr key={`${cl.dishName}-${cl.campus}`} className="hover:bg-canvas/60">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-ink">{cl.dishName}</p>
                    <p className="text-[11px] text-ink-muted">{cl.cuisine}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{cl.campus}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{cl.searches}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-muted">
                    {cl.predictedInterest}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                    {cl.explicitRequests}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-forest">
                    {cl.confirmedOrders}
                  </td>
                  <td className="px-5 py-3">
                    <StatusPill status={cl.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Partner Performance + Menu Graduation Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-border bg-surface overflow-hidden shadow-card">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Partner restaurant performance
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas text-[11px] uppercase tracking-wider text-ink-muted border-b border-border">
                <tr>
                  <th className="px-5 py-3">Kitchen</th>
                  <th className="px-3 py-3 text-right">Batches</th>
                  <th className="px-3 py-3 text-right">Fulfilment</th>
                  <th className="px-3 py-3 text-right">Gross sales</th>
                  <th className="px-5 py-3 text-right">Batch profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.restaurantPerf.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{r.name}</p>
                      <p className="text-[11px] text-ink-muted">
                        {r.neighborhood} · ★ {r.rating}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">{r.completedBatches}</td>
                    <td className="px-3 py-3 text-right font-mono">{r.fulfilmentRate}%</td>
                    <td className="px-3 py-3 text-right font-mono">
                      {formatINR(r.grossFoodSales)}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono font-semibold ${
                        r.netBatchProfit >= 0 ? "text-forest" : "text-crimson"
                      }`}
                    >
                      {formatINR(r.netBatchProfit, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 shadow-card space-y-3">
          <h2 className="font-serif text-xl font-semibold text-ink">
            Permanent menu pipeline
          </h2>
          <p className="text-xs text-ink-secondary">
            Proposed pilot thresholds: ≥3 batches, positive profit, ≥90% fulfilment, ≥25% repeat intent. Cumulative totals include prior seeded pilot rounds.
          </p>
          <div className="space-y-2.5">
            {data.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-canvas p-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {rec.meetsAllThresholds ? (
                    <CheckCircle2 className="h-4 w-4 text-forest shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-amber shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate">{rec.dish.canonicalName}</p>
                    <p className="text-[11px] text-ink-muted">
                      {rec.completedBatches}/3 batches · {formatINR(rec.cumulativeProfit, true)} ·{" "}
                      {Math.round(rec.repeatPurchaseRate * 100)}% repeat
                    </p>
                  </div>
                </div>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    rec.meetsAllThresholds ? "text-forest" : "text-amber"
                  }`}
                >
                  {rec.status === "APPROVED_FOR_PILOT"
                    ? "Approved"
                    : rec.meetsAllThresholds
                    ? "Eligible"
                    : "Pending"}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Swiggy MCP Status & Log */}
      <McpInspectorPanel
        mode={data.mcpStatus.mode}
        endpoint={data.mcpStatus.endpoint}
        defaultExpanded={false}
        calls={data.mcpRecords.slice(0, 8).map((r) => ({
          toolName: r.toolName,
          mode: r.mode,
          status: r.responseStatus,
          outcome: r.outcomeSummary,
          durationMs: r.durationMs,
          sanitizedParamsJson: r.sanitizedParamsJson,
        }))}
      />
    </div>
  );
}
