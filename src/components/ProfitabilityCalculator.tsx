"use client";

import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ReferenceLine,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { calculateBatchEconomics } from "@/lib/domain/economics";
import { formatINR } from "@/lib/utils";
import { Lock, Unlock, AlertCircle } from "lucide-react";

interface ProfitabilityChartProps {
  sellingPrice: number;
  variableCost: number;
  setupCost: number;
  confirmedQuantity: number;
  maxBatchCapacity: number;
  minOrderQuantityOverride?: number;
}

export function ProfitabilityVisualizer({
  sellingPrice,
  variableCost,
  setupCost,
  confirmedQuantity,
  maxBatchCapacity,
  minOrderQuantityOverride,
}: ProfitabilityChartProps) {
  const econ = useMemo(
    () =>
      calculateBatchEconomics({
        sellingPrice,
        variableCost,
        setupCost,
        confirmedQuantity,
        minOrderQuantityOverride,
      }),
    [sellingPrice, variableCost, setupCost, confirmedQuantity, minOrderQuantityOverride]
  );

  const chartData = useMemo(() => {
    const cap = Math.max(maxBatchCapacity, 28, confirmedQuantity + 4);
    const pts = [];
    for (let q = 0; q <= cap; q += 2) {
      pts.push({
        qty: q,
        profit: q * econ.contributionPerMeal - setupCost,
      });
    }
    return pts;
  }, [maxBatchCapacity, confirmedQuantity, econ.contributionPerMeal, setupCost]);

  if (!econ.isViableQuote) {
    return (
      <div className="rounded-xl border border-crimson-border bg-crimson-soft p-4 flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-crimson shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-crimson">
            Invalid quotation: contribution per meal is {formatINR(econ.contributionPerMeal)}
          </p>
          <p className="mt-1 text-xs text-crimson/90">
            Selling price ({formatINR(sellingPrice)}) must strictly exceed variable cost per meal (
            {formatINR(variableCost)}). Quotes with zero or negative contribution are rejected automatically.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-canvas p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Contribution / meal
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
            {formatINR(econ.contributionPerMeal)}
          </p>
          <p className="text-[11px] text-ink-muted">{Math.round(econ.marginPercent)}% gross margin</p>
        </div>
        <div className="rounded-xl border border-border bg-canvas p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Break-even qty
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-brand tabular-nums">
            {econ.minOrderQuantity} meals
          </p>
          <p className="text-[11px] text-ink-muted">
            ⌈{formatINR(setupCost)} ÷ {formatINR(econ.contributionPerMeal)}⌉
          </p>
        </div>
        <div className="rounded-xl border border-border bg-canvas p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Gross food sales
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
            {formatINR(econ.grossFoodSales)}
          </p>
          <p className="text-[11px] text-ink-muted">
            {econ.confirmedQuantity} × {formatINR(sellingPrice)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-canvas p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Batch profit
          </p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              econ.batchProfit >= 0 ? "text-forest" : "text-crimson"
            }`}
          >
            {formatINR(econ.batchProfit, true)}
          </p>
          <p className="text-[11px] text-ink-muted">After var. + setup costs</p>
        </div>
      </div>

      {/* Production lock status strip */}
      <div
        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
          econ.isProductionUnlocked
            ? "border-forest-border bg-forest-soft text-forest"
            : "border-amber-border bg-amber-soft text-amber"
        }`}
      >
        <div className="flex items-center gap-2">
          {econ.isProductionUnlocked ? (
            <Unlock className="h-4 w-4 shrink-0" />
          ) : (
            <Lock className="h-4 w-4 shrink-0" />
          )}
          <span>
            {econ.isProductionUnlocked
              ? `Production unlocked: ${econ.confirmedQuantity} confirmed meals meets minimum threshold (${econ.minOrderQuantity}).`
              : `Production locked: needs ${econ.mealsToBreakEven} more confirmed meal${
                  econ.mealsToBreakEven === 1 ? "" : "s"
                } to hit break-even (${econ.minOrderQuantity}).`}
          </span>
        </div>
        <span className="font-mono font-semibold tabular-nums shrink-0">
          {econ.confirmedQuantity} / {maxBatchCapacity} cap
        </span>
      </div>

      {/* Break-even curve */}
      <div className="h-52 w-full rounded-xl border border-border bg-surface p-3">
        <p className="text-[11px] font-medium text-ink-muted mb-1">
          Illustrative partner profit curve vs confirmed meals
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <AreaChart data={chartData} margin={{ top: 24, right: 20, left: 0, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD3" />
            <XAxis
              dataKey="qty"
              tick={{ fontSize: 11, fill: "#7D756B" }}
              unit="m"
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#7D756B" }}
              tickFormatter={(v) => `₹${v}`}
              width={54}
            />
            <Tooltip
              formatter={(value: number) => [formatINR(value, true), "Batch profit"]}
              labelFormatter={(label) => `${label} confirmed meals`}
              contentStyle={{
                borderRadius: 10,
                border: "1px solid #E6DFD3",
                fontSize: 12,
              }}
            />
            <ReferenceLine y={0} stroke="#1A1816" strokeWidth={1.2} />
            <ReferenceLine
              x={econ.minOrderQuantity}
              stroke="#FC5A1C"
              strokeDasharray="4 4"
              label={{
                value: `Break-even: ${econ.minOrderQuantity}`,
                position: "top",
                offset: 6,
                fontSize: 10,
                fontWeight: 600,
                fill: "#FC5A1C",
              }}
            />
            <ReferenceLine
              x={confirmedQuantity}
              stroke="#1F6E4A"
              strokeWidth={2}
              label={{
                value: `Now: ${confirmedQuantity}`,
                position: "insideBottomLeft",
                offset: 6,
                fontSize: 10,
                fontWeight: 600,
                fill: "#1F6E4A",
              }}
            />
            <Area
              type="monotone"
              dataKey="profit"
              stroke="#FC5A1C"
              fill="#FFF1EB"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
