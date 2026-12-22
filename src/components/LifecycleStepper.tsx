"use client";

import React from "react";
import { ACTIVE_LIFECYCLE_STEPS, FAILURE_STATUSES, type CampaignStatus } from "@/lib/domain/constants";
import { cn } from "@/lib/utils";
import { Check, AlertTriangle } from "lucide-react";

export function LifecycleStepper({ status }: { status: string }) {
  const isFailure = FAILURE_STATUSES.includes(status as CampaignStatus);

  if (isFailure) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-crimson-border bg-crimson-soft px-4 py-3 text-sm text-crimson">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="font-medium">
          Campaign stopped at failure state: {status.replaceAll("_", " ")}
        </span>
      </div>
    );
  }

  const currentIdx = ACTIVE_LIFECYCLE_STEPS.findIndex((s) => s.status === status);

  return (
    <div className="w-full overflow-x-auto pb-2">
      <ol className="flex min-w-[720px] items-center justify-between gap-1">
        {ACTIVE_LIFECYCLE_STEPS.map((step, idx) => {
          const isCompleted = currentIdx > idx;
          const isCurrent = currentIdx === idx;
          return (
            <li key={step.status} className="flex flex-1 flex-col items-center relative">
              {idx > 0 && (
                <div
                  className={cn(
                    "absolute top-3 right-1/2 h-[2px] w-full -translate-y-1/2",
                    idx <= currentIdx ? "bg-forest" : "bg-border"
                  )}
                />
              )}
              <div
                className={cn(
                  "relative z-10 flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold transition-colors",
                  isCompleted && "border-forest bg-forest text-white",
                  isCurrent && "border-brand bg-brand text-white ring-4 ring-brand-soft",
                  !isCompleted && !isCurrent && "border-border-strong bg-surface text-ink-muted"
                )}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </div>
              <span
                className={cn(
                  "mt-1.5 text-center text-[10px] leading-tight whitespace-nowrap",
                  isCurrent ? "font-semibold text-ink" : isCompleted ? "text-forest font-medium" : "text-ink-muted"
                )}
              >
                {step.shortLabel}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
