"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { BadgeCheck, CheckCircle2, Copy, Check, FileText, Smartphone } from "lucide-react";
import { partnersAPI } from "@/lib/api";
import { CBSE_PACKS, PACK_OPTIONS } from "@/lib/cbse";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

const CODE_KEY = "notenix_partner_code";
type Upi = { upi_id: string; payee: string; amount: number; reference: string; uri: string };
type Done = {
  id: number; reference: string; amount: number; pack: string; subjects: string; code: string | null;
  upi: Upi | null; accounts: { label?: string; details: Record<string, string> }[];
};

// Parent page form: pack + subjects, a partner's code (from ?code= or typed), the family's details.
// Then Google Pay: a UPI link with the amount and reference filled in (QR on a computer), and
// "I've paid", which flags it for the team. The team confirms it and the login is sent.
export default function CbsePassForm() {
  const [pack, setPack] = useState<string>("c10-duo");
  const [choice, setChoice] = useState<string>("both");
  const [code, setCode] = useState("");
  const [codeOk, setCodeOk] = useState<{ code: string; first_name: string } | null>(null);
  const [codeErr, setCodeErr] = useState("");
  const [f, setF] = useState({ parent_name: "", student_name: "", whatsapp: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [freePaper, setFreePaper] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [txn, setTxn] = useState("");
  const [claimed, setClaimed] = useState(false);

  const check = (c: string) => {
    setCodeErr("");
    if (!c) { setCodeOk(null); return; }
    partnersAPI.checkCode(c).then(({ data }) => {
      if (data.valid) { setCodeOk({ code: data.code, first_name: data.first_name }); try { localStorage.setItem(CODE_KEY, data.code); } catch {} }
      else { setCodeOk(null); setCodeErr("That code isn't valid. Check it with the person who shared it."); }
    }).catch(() => {});
  };

  const pickPack = (p: string) => {
    setPack(p);
    const opts = PACK_OPTIONS[p] || [];
    setChoice(opts.length === 1 ? opts[0].key : "");
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    let c = (q.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!c) { try { c = localStorage.getItem(CODE_KEY) || ""; } catch {} }
    const p = q.get("pack");
    if (p && CBSE_PACKS.some((x) => x.key === p)) pickPack(p);
    if (c) { setCode(c); check(c); }
    partnersAPI.config().then(({ data }) => setFreePaper(data.free_paper_url || null)).catch(() => {});
  }, []);

  const chosen = CBSE_PACKS.find((x) => x.key === pack)!;
  const opts = PACK_OPTIONS[pack] || [];
  const off = codeOk ? chosen.discount : 0;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!choice) { setError("Please choose the subject(s)."); return; }
    setError(""); setBusy(true);
    try {
      const { data } = await partnersAPI.requestPass({ ...f, email: f.email || undefined, pack, choice, code: codeOk?.code || undefined });
      setDone(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      const d = err.response?.data?.detail;
      setError(typeof d === "string" ? d : "Couldn't send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const claim = async () => {
    if (!done) return;
    setBusy(true);
    try { await partnersAPI.claimPaid(done.id, done.reference, txn || undefined); setClaimed(true); }
    catch { setError("Couldn't send that. Please WhatsApp us your payment screenshot instead."); }
    finally { setBusy(false); }
  };

  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => { setCopied(t); setTimeout(() => setCopied(""), 1500); });

  if (done && claimed) {
    return (
      <div className="card p-6 sm:p-8" role="status">
        <CheckCircle2 size={36} className="text-emerald-600" />
        <h3 className="mt-3 text-xl font-bold text-ink">Thank you! We&apos;re checking your payment</h3>
        <p className="mt-2 text-ink-muted">
          We check Google Pay payments within a few hours (9 am to 9 pm). As soon as it&apos;s confirmed we send the
          Notenix login on WhatsApp to <b className="text-ink">{f.whatsapp}</b>{f.email ? <> and by email</> : null}.
          Your reference is <b className="font-mono text-ink">{done.reference}</b>.
        </p>
      </div>
    );
  }

  if (done) {
    const upi = done.upi;
    return (
      <div className="card p-6 sm:p-8">
        <h3 className="text-xl font-bold text-ink">Pay ₹{done.amount} with Google Pay</h3>
        <p className="mt-1 text-sm text-ink-muted">
          {done.pack}{done.subjects && !done.pack.includes(done.subjects) ? `: ${done.subjects}` : ""}{done.code ? <> · code <b className="text-ink">{done.code}</b> applied</> : null}
        </p>

        {upi ? (
          <div className="mt-6 grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <a href={upi.uri}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#1A73E8] px-6 py-4 text-lg font-bold text-white shadow-sm transition-colors hover:bg-[#1765CC] md:hidden">
                <Smartphone size={20} /> Pay ₹{done.amount} with Google Pay
              </a>
              <p className="mt-2 text-center text-xs text-ink-subtle md:hidden">Opens Google Pay (or PhonePe, Paytm, any UPI app) with everything filled in.</p>
              {/* Often the form is filled on the student's phone and paid from a parent's: they scan this. */}
              <div className="mt-5 flex items-center gap-4 rounded-xl border border-line bg-white p-4 md:hidden">
                <QRCodeSVG value={upi.uri} size={120} level="M" className="shrink-0" />
                <div className="text-sm">
                  <div className="font-semibold text-ink">Paying from another phone?</div>
                  <p className="mt-1 text-ink-muted">Scan this QR code with Google Pay. The amount and reference are already in it.</p>
                </div>
              </div>
              <ol className="mt-5 space-y-2 text-sm text-ink-muted md:mt-0">
                <li className="hidden md:block"><b className="text-ink">1.</b> Open Google Pay on your phone and scan the QR code.</li>
                <li><b className="text-ink md:hidden">1.</b><b className="hidden text-ink md:inline">2.</b> Check it says <b className="text-ink">{upi.payee.toUpperCase()}</b> (the company behind Notenix), the amount is <b className="text-ink">₹{done.amount}</b> and the note says <b className="font-mono text-ink">{done.reference}</b>.</li>
                <li><b className="text-ink md:hidden">2.</b><b className="hidden text-ink md:inline">3.</b> Pay, then come back here and press <b className="text-ink">I&apos;ve paid</b>.</li>
              </ol>
              <div className="mt-5 grid gap-2 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">UPI ID</div>
                  <button type="button" onClick={() => copy(upi.upi_id)} className="mt-0.5 inline-flex items-center gap-1.5 font-mono font-semibold text-ink">
                    {upi.upi_id} {copied === upi.upi_id ? <Check size={14} className="text-emerald-600" /> : <Copy size={13} className="text-ink-subtle" />}
                  </button>
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Reference</div>
                  <button type="button" onClick={() => copy(done.reference)} className="mt-0.5 inline-flex items-center gap-1.5 font-mono font-semibold text-ink">
                    {done.reference} {copied === done.reference ? <Check size={14} className="text-emerald-600" /> : <Copy size={13} className="text-ink-subtle" />}
                  </button>
                </div>
              </div>
            </div>
            <div className="hidden flex-col items-center rounded-2xl border border-line bg-white p-4 md:flex">
              <QRCodeSVG value={upi.uri} size={190} level="M" />
              <div className="mt-2 text-xs font-medium text-ink-muted">Scan with Google Pay</div>
            </div>
          </div>
        ) : (
          <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            Our Google Pay details are being set up. We&apos;ll WhatsApp you the payment details for reference <b>{done.reference}</b> shortly.
          </p>
        )}

        <div className="mt-6 border-t border-line pt-5">
          <Field label="UPI transaction ID (optional)" hint="The 12-digit UPI reference on your Google Pay receipt helps us find it faster">
            <Input value={txn} onChange={(e) => setTxn(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 40))} placeholder="e.g. 433012345678" inputMode="numeric" />
          </Field>
          {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
          <Button size="lg" className="mt-4 w-full sm:w-auto" loading={busy} onClick={claim}>I&apos;ve paid ₹{done.amount}</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-6 p-6 sm:p-8">
      <fieldset>
        <legend className="text-sm font-semibold text-ink">1. Choose a pack</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {CBSE_PACKS.map((x) => (
            <label key={x.key} className={cn("flex cursor-pointer items-start justify-between gap-3 rounded-xl p-4 ring-1 transition-colors",
              pack === x.key ? "bg-brand-50 ring-2 ring-brand-500" : "ring-line hover:bg-slate-50")}>
              <span className="flex items-start gap-2.5">
                <input type="radio" name="pack" value={x.key} checked={pack === x.key} onChange={() => pickPack(x.key)} className="mt-1 accent-brand-600" />
                <span className="text-sm font-medium text-ink">{x.label}</span>
              </span>
              <span className="text-right">
                {codeOk ? (
                  <><span className="block text-xs text-ink-subtle line-through">₹{x.price}</span><span className="font-bold text-ink">₹{x.price - x.discount}</span></>
                ) : <span className="font-bold text-ink">₹{x.price}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {opts.length > 1 && (
        <fieldset>
          <legend className="text-sm font-semibold text-ink">2. Which subject{pack === "c12-trio" ? "s" : ""}?</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {opts.map((o) => (
              <label key={o.key} className={cn("cursor-pointer rounded-full px-4 py-2 text-sm font-medium ring-1 transition-colors",
                choice === o.key ? "bg-brand-600 text-white ring-brand-600" : "text-ink ring-line hover:bg-slate-50")}>
                <input type="radio" name="choice" value={o.key} checked={choice === o.key} onChange={() => setChoice(o.key)} className="sr-only" />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div>
        <Field label="Referral code (optional)" hint="From the student or friend who told you about Notenix">
          <div className="flex gap-2">
            <Input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20)); setCodeOk(null); }}
              onBlur={() => check(code)} placeholder="e.g. RAHUL47" className="font-mono uppercase" />
            <Button type="button" variant="secondary" onClick={() => check(code)}>Apply</Button>
          </div>
        </Field>
        {codeOk && (
          <p className="mt-2 flex items-center gap-2 text-sm font-medium text-emerald-700">
            <BadgeCheck size={16} /> Code {codeOk.code} applied: ₹{chosen.discount} off, from {codeOk.first_name}.
          </p>
        )}
        {codeErr && <p className="mt-2 text-sm text-red-600">{codeErr}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Parent's name"><Input required value={f.parent_name} onChange={set("parent_name")} maxLength={120} autoComplete="name" /></Field>
        <Field label="Student's name"><Input required value={f.student_name} onChange={set("student_name")} maxLength={120} /></Field>
        <Field label="WhatsApp number" hint="We send the login here"><Input required type="tel" value={f.whatsapp} onChange={set("whatsapp")} placeholder="98765 43210" autoComplete="tel" /></Field>
        <Field label="Email (optional)"><Input type="email" value={f.email} onChange={set("email")} autoComplete="email" /></Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <div>
          <div className="text-sm text-ink-muted">You pay</div>
          <div className="text-2xl font-bold text-ink">₹{chosen.price - off}{off > 0 && <span className="ml-2 text-sm font-medium text-emerald-700">₹{off} off</span>}</div>
        </div>
        <Button type="submit" size="lg" loading={busy}>Continue to Google Pay</Button>
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {freePaper && (
        <a href={freePaper} className="flex items-center gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
          <FileText size={18} className="shrink-0" /> <span>Not sure yet? <b>Try a full board paper free</b> first.</span>
        </a>
      )}
      <p className="text-xs text-ink-subtle">
        By continuing you agree to our <a href="/terms" className="underline">terms</a>, <a href="/refunds" className="underline">refund policy</a> and{" "}
        <a href="/privacy" className="underline">privacy policy</a>.
      </p>
    </form>
  );
}
