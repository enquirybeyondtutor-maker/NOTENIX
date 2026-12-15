"use client";
import { CreditCard, Landmark } from "lucide-react";

export type PayMethod = "online" | "bank";

// "Pay online now" (Razorpay) or "Bank transfer", shown at the top of a checkout's payment step.
// Only rendered when online payment is switched on (useOnlinePay()).
export default function PayMethodChoice({ value, onChange, country }: {
  value: PayMethod; onChange: (m: PayMethod) => void; country?: string;
}) {
  const india = country === "IN";
  const opts: { key: PayMethod; icon: typeof CreditCard; title: string; text: string; tag?: string }[] = [
    { key: "online", icon: CreditCard, title: "Pay online now",
      text: india ? "UPI, debit or credit card, netbanking or wallet. Access switches on straight away."
        : "Debit or credit card, from any country, in your own currency. Access switches on straight away.",
      tag: "Fastest" },
    { key: "bank", icon: Landmark, title: "Bank transfer",
      text: "Pay from your bank or Wise, then tell us. We switch access on once it arrives, usually within 24 hours." },
  ];
  return (
    <div role="radiogroup" aria-label="How would you like to pay?" className="grid gap-3 sm:grid-cols-2">
      {opts.map(({ key, icon: Icon, title, text, tag }) => {
        const on = value === key;
        return (
          <button key={key} type="button" role="radio" aria-checked={on} onClick={() => onChange(key)}
            className={`rounded-xl border p-4 text-left transition-colors ${on ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-300" : "border-line bg-white hover:border-brand-300"}`}>
            <span className="flex items-center gap-2 font-semibold text-ink">
              <Icon size={16} className="text-brand-600" /> {title}
              {tag && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{tag}</span>}
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-ink-muted">{text}</span>
          </button>
        );
      })}
    </div>
  );
}
