"use client";
import { useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { payOnline, payError } from "@/lib/razorpay";

/** Shown when a checkout's online payment window was closed before paying: the order is saved,
 *  so the payer can open the window again. `what` finishes "… switches on as soon as it's paid". */
export default function FinishOnlinePay({ reference, price, what, country, onPaid }: {
  reference: string; price: string; what: string; country?: string; onPaid: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = async () => {
    setBusy(true); setError("");
    try {
      if ((await payOnline(reference, country)) === "paid") onPaid();
    } catch (err) {
      setError(payError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card p-8 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-600"><Lock size={26} /></span>
      <h1 className="mt-4 text-2xl font-bold text-ink">Finish paying {price}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        The payment isn&apos;t finished yet. Open the secure payment window to pay by card{country === "IN" ? ", UPI or netbanking" : ""};
        {" "}{what} switches on as soon as it&apos;s paid.
      </p>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <Button onClick={open} loading={busy} className="mt-6 w-full"><Lock size={15} /> Pay {price} now</Button>
      <p className="mt-3 text-xs text-ink-muted">Reference <b className="font-mono">{reference}</b>. Prefer bank transfer? Email support@notenix.com with this reference.</p>
    </div>
  );
}
