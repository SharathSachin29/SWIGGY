"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { CAMPAIGN_STATUS_META, type CampaignStatus } from "@/lib/domain/constants";

export function StatusPill({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const meta = CAMPAIGN_STATUS_META[status as CampaignStatus];
  const label = meta?.label ?? status.replaceAll("_", " ");
  const tone = meta?.tone ?? "neutral";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap",
        tone === "brand" && "bg-brand-soft text-brand border-brand-border",
        tone === "forest" && "bg-forest-soft text-forest border-forest-border",
        tone === "amber" && "bg-amber-soft text-amber border-amber-border",
        tone === "crimson" && "bg-crimson-soft text-crimson border-crimson-border",
        tone === "neutral" && "bg-muted text-ink-secondary border-border",
        className
      )}
    >
      {label}
    </span>
  );
}

export function AvailabilityBadge({ status }: { status: string }) {
  if (status === "AVAILABLE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-forest-border bg-forest-soft px-2.5 py-0.5 text-[11px] font-semibold text-forest">
        <span className="h-1.5 w-1.5 rounded-full bg-forest" />
        Available nearby
      </span>
    );
  }
  if (status === "UNCERTAIN") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-border bg-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-amber">
        <span className="h-1.5 w-1.5 rounded-full bg-amber" />
        Availability uncertain
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-crimson-border bg-crimson-soft px-2.5 py-0.5 text-[11px] font-semibold text-crimson">
      <span className="h-1.5 w-1.5 rounded-full bg-crimson" />
      Missing locally
    </span>
  );
}

export function DietaryMark({ type }: { type: string }) {
  const isVeg = type === "VEG";
  const isEgg = type === "EGGETARIAN";
  const color = isVeg ? "border-forest text-forest" : isEgg ? "border-amber text-amber" : "border-crimson text-crimson";
  const dot = isVeg ? "bg-forest" : isEgg ? "bg-amber" : "bg-crimson";
  const label = isVeg ? "Veg" : isEgg ? "Egg" : "Non-veg";

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
      <span className={cn("inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border", color)}>
        <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      </span>
      {label}
    </span>
  );
}

export function MetricTile({
  label,
  value,
  sublabel,
  tone = "default",
}: {
  label: string;
  value: string;
  sublabel?: string;
  tone?: "default" | "positive" | "negative" | "brand";
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
        {label}
      </p>
      <p
        className={cn(
          "mt-1.5 font-mono text-2xl font-semibold tabular-nums tracking-tight",
          tone === "positive" && "text-forest",
          tone === "negative" && "text-crimson",
          tone === "brand" && "text-brand",
          tone === "default" && "text-ink"
        )}
      >
        {value}
      </p>
      {sublabel ? (
        <p className="mt-1 text-xs text-ink-secondary">{sublabel}</p>
      ) : null}
    </div>
  );
}

const BUNDLED_DISH_IMAGES = new Set([
  "/images/dishes/masor-tenga.jpg",
  "/images/dishes/khar.jpg",
  "/images/dishes/til-pitha.jpg",
  "/images/dishes/duck-curry.jpg",
  "/images/dishes/litti-chokha.jpg",
]);

export function DishThumbnail({
  src,
  alt,
  className,
  compact = false,
}: {
  src: string;
  alt: string;
  className?: string;
  compact?: boolean;
}) {
  // Known bundled list prevents browser 404 console errors for non-bundled regional dishes.
  const isBundled = Boolean(src && BUNDLED_DISH_IMAGES.has(src));
  const [failed, setFailed] = React.useState(!isBundled);

  if (failed) {
    const tones = [
      "bg-[#F6EDE2] text-[#7A3B1E]",
      "bg-[#EAF1EC] text-[#22543D]",
      "bg-[#F3ECE6] text-[#5C4033]",
      "bg-[#EFECE4] text-[#4A463B]",
    ];
    let hash = 0;
    for (let i = 0; i < alt.length; i++) hash = (hash * 31 + alt.charCodeAt(i)) % tones.length;
    const tone = tones[Math.abs(hash) % tones.length];
    const initials = alt
      .split(/\s+/)
      .filter((w) => !["and", "the", "of"].includes(w.toLowerCase()))
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");

    return (
      <div
        className={cn(
          "flex h-full w-full flex-col items-center justify-center p-3 text-center select-none",
          tone,
          className
        )}
      >
        {compact ? (
          <span className="font-serif text-lg font-bold tracking-tight opacity-85">
            {initials}
          </span>
        ) : (
          <>
            <span className="mt-5 text-[10px] font-mono uppercase tracking-[0.2em] opacity-65">
              Regional Dish
            </span>
            <span className="mt-1.5 font-serif text-xl font-semibold leading-snug line-clamp-2 max-w-[200px]">
              {alt}
            </span>
            <span className="mt-2 text-[10px] opacity-60">Photo pending pilot shoot</span>
          </>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={cn("object-cover w-full h-full", className)}
    />
  );
}
