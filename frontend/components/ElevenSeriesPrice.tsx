"use client";
import { useEffect, useState } from "react";
import { ELEVEN, elevenPrice } from "@/lib/elevenSeries";

// Price of the 11+ Mock Series (one price; the early-bird branch stays for a future offer).
// Rendered after mount so a cached page never shows a stale price.
export default function ElevenSeriesPrice({ variant = "line" }: { variant?: "amount" | "line" | "card" }) {
  const [p, setP] = useState<{ amount: number; early: boolean } | null>(null);
  useEffect(() => setP(elevenPrice()), []);
  if (!p) return variant === "amount" ? null : <span className="inline-block h-5 w-48 animate-pulse rounded bg-brand-100 align-middle" />;
  if (variant === "amount") return <>£{p.amount}</>;
  if (variant === "card") {
    return (
      <div>
        <p className="flex items-baseline gap-2">
          <span className="text-4xl font-bold tracking-tight text-ink">£{p.amount}</span>
          {p.early && <span className="text-lg text-ink-subtle line-through">£{ELEVEN.price}</span>}
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          {p.early ? <>Early-bird price until {ELEVEN.earlyLabel}. One payment for all 10 mocks.</> : <>One payment for all 10 mocks.</>}
        </p>
      </div>
    );
  }
  return p.early
    ? <><b className="font-semibold text-ink">£{p.amount}</b> if you enrol by {ELEVEN.earlyLabel}, then £{ELEVEN.price}</>
    : <><b className="font-semibold text-ink">£{p.amount}</b> for all 10 mocks</>;
}
