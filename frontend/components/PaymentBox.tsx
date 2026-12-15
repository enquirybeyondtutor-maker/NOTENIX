"use client";
import { useEffect, useState } from "react";
import { Copy, Check, Landmark, Send, Lock } from "lucide-react";
import { paymentsAPI } from "@/lib/api";
import { coursesAPI } from "@/lib/coursesApi";
import { Button } from "./ui/Button";
import { Input, Select, Field } from "./ui/Input";
import PayLink from "./PayLink";
import { type Account, useCountry, useRates, pickAccounts, countryName } from "@/lib/country";
import { ONLINE_VIA, useOnlinePay, payOnline, payError, onlinePrice } from "@/lib/razorpay";
import PayerDetailsFields from "@/components/PayerDetailsFields";


function CopyValue({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
      className="inline-flex items-center gap-1.5 font-mono text-sm font-medium text-ink hover:text-brand-600"
      title="Copy"
    >
      {value} {done ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} className="text-ink-subtle" />}
    </button>
  );
}

// Bank-transfer instructions + "I've paid" form. Used for Pro, paid test requests, buying a course
// and unlocking tests that are locked until paid.
export default function PaymentBox({
  purpose, requestId, course, amount, currency, reference, onClaimed,
}: {
  purpose: "pro" | "test_request" | "course" | "unlock";
  requestId?: number;
  course?: string;
  amount: number;
  currency: string;
  reference: string;
  onClaimed?: () => void;
}) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [via, setVia] = useState("");
  const [payerName, setPayerName] = useState("");
  const [note, setNote] = useState("");
  const [dob, setDob] = useState("");
  const [payerCountry, setPayerCountry] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const country = useCountry();
  const rates = useRates();
  const onlineOn = useOnlinePay();
  const [onlineRef, setOnlineRef] = useState("");   // set once the online payment is saved, for a retry

  // Pay online through Razorpay: save the payment as online, then open the payment window.
  const payNow = async () => {
    setBusy(true); setError("");
    try {
      let ref = onlineRef;
      if (!ref) {
        const body = { paid_via: ONLINE_VIA, payer_country: payerCountry || undefined };
        const { data } = purpose === "course" && course
          ? await coursesAPI.buy({ course, ...body })
          : await paymentsAPI.claim({ purpose: purpose as "pro" | "test_request" | "unlock", request_id: requestId, ...body });
        ref = data.reference;
        setOnlineRef(ref);
      }
      if ((await payOnline(ref, country)) === "paid") {
        setMsg("Payment complete. Thank you: it's switched on now, and we've emailed your receipt.");
        onClaimed?.();
      }
    } catch (err) {
      setError(payError(err));
    } finally {
      setBusy(false);
    }
  };
  const onlineLabel = currency.toUpperCase() === "GBP" ? onlinePrice(amount, country, rates) : `${currency} ${amount.toFixed(2)}`;

  useEffect(() => {
    paymentsAPI.accounts()
      .then((r) => setAccounts(r.data.accounts || []))
      .catch(() => setAccounts([]));
  }, []);

  // Visitor's local account first; preselect it in "Paid to".
  const { shown: ordered, local: isLocal } = pickAccounts(accounts || [], country);
  const local = isLocal ? ordered : [];
  useEffect(() => { if (ordered[0]) setVia(ordered[0].label); }, [accounts, country]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      if (purpose === "course" && course) await coursesAPI.buy({ course, paid_via: via, payer_name: payerName, payer_note: note, payer_dob: dob, payer_country: payerCountry });
      else await paymentsAPI.claim({ purpose: purpose as "pro" | "test_request" | "unlock", request_id: requestId, paid_via: via, payer_name: payerName, payer_note: note, payer_dob: dob, payer_country: payerCountry });
      setMsg("Thanks! We'll check our account and confirm by email, usually within 24 hours.");
      onClaimed?.();
    } catch (err: any) {
      setError(err.response?.data?.detail || "Couldn't send that. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (accounts === null) return <div className="text-sm text-ink-muted">Loading payment details…</div>;

  const online = onlineOn && !msg && (
    <div className="space-y-3 rounded-xl border border-brand-300 bg-brand-50/60 p-5">
      <p className="font-semibold text-ink">Pay online now</p>
      <p className="text-sm text-ink-muted">
        {country === "IN" ? "UPI, card, netbanking or wallet" : "Debit or credit card, from any country, in your own currency"}.
        It switches on as soon as you&apos;ve paid. Payments are processed securely by Razorpay.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button onClick={payNow} loading={busy}><Lock size={15} /> Pay {onlineLabel} now</Button>
    </div>
  );

  if (!accounts.length && onlineOn) {
    return <div className="space-y-5">{online}{msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</div>}</div>;
  }

  if (!accounts.length) {
    return (
      <div className="rounded-lg border border-line bg-slate-50 p-4 text-sm text-ink-muted">
        Online payment details aren't set up yet. Email{" "}
        <a href={`mailto:support@notenix.com?subject=${encodeURIComponent("Payment " + reference)}`} className="font-medium text-brand-600">support@notenix.com</a>{" "}
        with reference <b>{reference}</b> and we'll send you the details.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {online}
      {online && <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Or pay by bank transfer</p>}
      <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
        <div className="text-sm text-ink-muted">Amount</div>
        <div className="text-2xl font-bold text-ink">{currency} {amount.toFixed(2)}</div>
        <div className="mt-2 text-sm text-ink-muted">
          Payment reference (add it to your transfer): <CopyValue value={reference} />
        </div>
        <p className="mt-2 text-xs text-ink-subtle">
          Paying in another currency? Send the equivalent amount; your bank or Wise shows the conversion.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {ordered.map((a) => (
          <div key={a.label} className={`card p-4 ${local.includes(a) ? "border-brand-300 ring-1 ring-brand-200" : ""}`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Landmark size={15} className="text-brand-600" /> {a.label}
            </div>
            {local.includes(a) && <span className="mt-2 inline-block rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">For {countryName(country)}</span>}
            {a.amount && <p className="mt-2 text-sm text-ink">Send <b>{a.amount}</b></p>}
            <dl className="mt-3 space-y-2">
              {Object.entries(a.details).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-ink-subtle">{k}</dt>
                  <dd><CopyValue value={String(v)} /></dd>
                </div>
              ))}
            </dl>
            {a.pay_link && <div className="mt-3"><PayLink href={a.pay_link} label={`Pay ${currency} ${amount.toFixed(2)}`} /></div>}
            {a.note && <p className="mt-3 text-xs text-ink-subtle">{a.note}</p>}
          </div>
        ))}
      </div>

      {msg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</div>
      ) : (
        <form onSubmit={submit} className="card space-y-4 p-5">
          <h3 className="font-semibold text-ink">Paid? Tell us so we can match it</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Paid to">
              <Select value={via} onChange={(e) => setVia(e.target.value)}>
                {ordered.map((a) => <option key={a.label}>{a.label}</option>)}
              </Select>
            </Field>
            <Field label="Name on the paying account">
              <Input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="e.g. parent's name" required />
            </Field>
          </div>
          <PayerDetailsFields country={payerCountry} dob={dob} onCountry={setPayerCountry} onDob={setDob} />
          <Field label="Transfer ID or note (optional)" hint="Amount and currency sent, Wise/UPI transaction ID, date…">
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" loading={busy}><Send size={15} /> I've paid</Button>
        </form>
      )}
    </div>
  );
}
