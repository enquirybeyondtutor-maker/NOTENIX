"use client";
import { useCountry, usePriceTables, useRates, type Plan } from "@/lib/country";
import { onlinePrice } from "@/lib/razorpay";

// Shows the price in the visitor's own currency (e.g. "₹7,999" in India, "US$129" in the US) with
// the GBP price beside it. It uses the same rule as checkout's online payment (lib/razorpay
// onlinePrice), so the amount on every marketing page is the amount charged at checkout.
// With `plan`, the plan's fixed local price is shown. UK, unknown and server render: GBP only.
export default function LocalPrice({ gbp, plan, className, subClassName }: { gbp: number; plan?: Plan; className?: string; subClassName?: string }) {
  const country = useCountry();
  const rates = useRates();
  const tables = usePriceTables();
  const shown = country ? onlinePrice(gbp, country, rates, plan ? tables?.[plan] : null) : null;
  const local = shown && !shown.startsWith("£") ? shown : null;
  return (
    <>
      <span className={className}>{local ?? `£${gbp}`}</span>
      {local && <span className={subClassName}> (£{gbp})</span>}
    </>
  );
}
