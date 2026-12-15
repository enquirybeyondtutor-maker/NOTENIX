"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { localAmount, formatMoney, type PriceTable } from "@/lib/country";

// Online payments through Razorpay (backend routers/razorpay.py). A checkout saves its payment
// with paid_via = ONLINE_VIA, then calls pay(reference) to open Razorpay Checkout. Razorpay shows
// the methods for the payer's currency: card, UPI, netbanking, wallets, international cards.
export const ONLINE_VIA = "Online (Razorpay)";

export type PayResult = "paid" | "dismissed";

declare global {
  interface Window { Razorpay?: any }
}

let configPromise: Promise<{ enabled: boolean; key_id: string | null }> | null = null;
function loadConfig() {
  configPromise ??= api.get("/payments/razorpay/config").then((r) => r.data).catch(() => ({ enabled: false, key_id: null }));
  return configPromise;
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  scriptPromise ??= new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => { scriptPromise = null; reject(new Error("Couldn't load the payment window. Check your connection and try again.")); };
    document.body.appendChild(s);
  });
  return scriptPromise;
}

/** Opens Razorpay for the checkout's saved payment. Resolves "paid" once Notenix has verified the
 *  payment and switched access on, or "dismissed" if the payer closed the window. Throws with a
 *  message the page can show. */
export async function payOnline(reference: string, country?: string): Promise<PayResult> {
  await loadScript();
  const { data: o } = await api.post("/payments/razorpay/order", { reference, country: country || undefined });
  return new Promise<PayResult>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: o.key_id, order_id: o.order_id, amount: o.amount, currency: o.currency,
      name: o.name, description: o.description, prefill: o.prefill,
      notes: { reference: o.reference }, theme: { color: "#4f46e5" },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        try {
          await api.post("/payments/razorpay/verify", resp);
          resolve("paid");
        } catch (err: any) {
          reject(new Error(err.response?.data?.detail || "Your payment went through but we couldn't confirm it yet. We'll switch your access on shortly; email support@notenix.com if it isn't on within an hour."));
        }
      },
      modal: { ondismiss: () => resolve("dismissed") },
    });
    rzp.on("payment.failed", () => { /* Razorpay shows the reason and lets the payer retry in the same window */ });
    rzp.open();
  });
}

/** Whether online payment is switched on (Razorpay keys set on the server). */
export function useOnlinePay(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { loadConfig().then((c) => setEnabled(!!c.enabled)); }, []);
  return enabled;
}

/** A readable message from an axios error or Error. */
export function payError(err: any, fallback = "Couldn't start the payment. Please try again."): string {
  return err?.response?.data?.detail || err?.message || fallback;
}

// Same map as the backend (routers/razorpay.py COUNTRY_CURRENCY): a GBP price is charged online
// in the payer's own currency. Countries not listed pay in GBP.
const EU = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"];
const COUNTRY_CURRENCY: Record<string, string> = {
  GB: "GBP", IN: "INR", AE: "AED", US: "USD", CA: "CAD", AU: "AUD", NZ: "NZD", SG: "SGD", TH: "THB",
  ...Object.fromEntries(EU.map((c) => [c, "EUR"])),
};
export const onlineCurrency = (country: string) => COUNTRY_CURRENCY[country] || "GBP";

/** What paying a GBP price online costs this visitor, e.g. 99 → "₹10,899" in India, "£99" in the UK. */
export function onlinePrice(gbp: number, country: string, rates: Record<string, number> | null, table?: PriceTable | null): string {
  const cur = onlineCurrency(country);
  // A course with a fixed price in this currency is charged that (backend pricing.local_price).
  if (table?.[cur] && table.GBP === gbp) return formatMoney(table[cur], cur);
  return localAmount(gbp, cur, rates) || formatMoney(gbp, "GBP");
}
