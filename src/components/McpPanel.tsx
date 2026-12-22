"use client";

import React, { useState } from "react";
import { Terminal, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export interface McpCallLog {
  toolName: string;
  mode: string;
  status: string;
  outcome: string;
  durationMs: number;
  sanitizedParamsJson?: string;
}

export function McpInspectorPanel({
  mode,
  endpoint = "https://mcp.swiggy.com/food",
  calls,
  defaultExpanded = false,
}: {
  mode: string;
  endpoint?: string;
  calls: McpCallLog[];
  defaultExpanded?: boolean;
}) {
  const [open, setOpen] = useState(defaultExpanded);

  return (
    <div className="rounded-xl border border-border bg-surface overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-canvas transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="h-4 w-4 text-ink-secondary shrink-0" />
          <span className="text-xs font-semibold text-ink">
            Swiggy MCP Integration Inspector
          </span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
              mode === "LIVE_MCP"
                ? "border-forest-border bg-forest-soft text-forest"
                : "border-amber-border bg-amber-soft text-amber"
            )}
          >
            {mode === "LIVE_MCP" ? "LIVE MCP" : "SIMULATION MODE"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-ink-muted shrink-0">
          <span className="hidden sm:inline font-mono text-[11px]">{calls.length} call(s)</span>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-border bg-canvas p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[11px] text-ink-secondary font-mono">
            <span>
              Endpoint: <strong className="text-ink">{endpoint}</strong>
            </span>
            <span>
              Auth: <strong className="text-ink">OAuth 2.1 + PKCE</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-forest">
              <ShieldCheck className="h-3.5 w-3.5" /> Read-only discovery tools only
            </span>
          </div>

          <p className="text-xs text-ink-secondary">
            Supported Swiggy MCP tools: <code className="font-mono text-[11px] bg-surface px-1 py-0.5 rounded border border-border">search_restaurants</code>,{" "}
            <code className="font-mono text-[11px] bg-surface px-1 py-0.5 rounded border border-border">search_menu</code>,{" "}
            <code className="font-mono text-[11px] bg-surface px-1 py-0.5 rounded border border-border">get_restaurant_menu</code>. Demand aggregation, batch quotation, confirmations, and menu graduation are custom Swiggy Unlisted backend capabilities.
          </p>

          {calls.length === 0 ? (
            <p className="text-xs text-ink-muted italic">No MCP adapter calls recorded in this view yet.</p>
          ) : (
            <div className="space-y-2">
              {calls.map((c, idx) => (
                <div
                  key={`${c.toolName}-${idx}`}
                  className="rounded-lg border border-border bg-surface p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ink">{c.toolName}</span>
                    <div className="flex items-center gap-2 font-mono text-[10px]">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-ink-secondary">
                        {c.mode}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-semibold",
                          c.status === "SUCCESS"
                            ? "bg-forest-soft text-forest"
                            : "bg-amber-soft text-amber"
                        )}
                      >
                        {c.status}
                      </span>
                      <span className="text-ink-muted">{c.durationMs}ms</span>
                    </div>
                  </div>
                  <p className="mt-1 text-ink-secondary">{c.outcome}</p>
                  {c.sanitizedParamsJson && (
                    <pre className="mt-1.5 overflow-x-auto rounded bg-canvas p-2 font-mono text-[10px] text-ink-muted border border-border">
                      {c.sanitizedParamsJson}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
