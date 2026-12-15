"use client";
import { useLocalPrice, type Plan } from "@/lib/country";

// Shows the price in the visitor's currency (e.g. "A$290") with the GBP price beside it.
// UK and unknown visitors see the GBP price only. Server render shows GBP.
// With `plan`, the plan's fixed local price is shown (the one charged), not GBP at today's rate.
export default function LocalPrice({ gbp, plan, className, subClassName }: { gbp: number; plan?: Plan; className?: string; subClassName?: string }) {
  const local = useLocalPrice(gbp, plan);
  return (
    <>
      <span className={className}>{local ?? `£${gbp}`}</span>
      {local && <span className={subClassName}> (£{gbp})</span>}
    </>
  );
}
