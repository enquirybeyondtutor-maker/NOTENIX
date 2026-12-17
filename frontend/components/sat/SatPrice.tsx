"use client";
import LocalPrice from "@/components/LocalPrice";

/** The Notenix SAT price in the visitor's currency: the same amount the pricing page and checkout show. */
export default function SatPrice({ className = "" }: { className?: string }) {
  return <LocalPrice gbp={99} plan="sat" className={className} subClassName="text-sm font-normal text-ink-subtle" />;
}
