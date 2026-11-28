"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, CheckCircle2, Copy, Check, FileText } from "lucide-react";
import { partnersAPI } from "@/lib/api";
import { CBSE_PACKS } from "@/lib/cbse";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

const CODE_KEY = "notenix_partner_code";
type Done = { reference: string; amount: number; pack: string; code: string | null; accounts: { label?: string; details: Record<string, string> }[] };

// Parent page form: picks a pack, applies a partner's code (from ?code= or typed), records the
// request and shows how to pay by UPI. The team confirms the payment and opens the pass.
export default function CbsePassForm() {
  const [pack, setPack] = useState<string>("c10-duo");
  const [code, setCode] = useState("");
  const [codeOk, setCodeOk] = useState<{ code: string; first_name: string } | null>(null);
  const [codeErr, setCodeErr] = useState("");
  const [f, setF] = useState({ parent_name: "", student_name: "", whatsapp: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [freePaper, setFreePaper] = useState<string | null>(null);
  const [copied, setCopied] = useState("");

  const check = (c: string) => {
    setCodeErr("");
    if (!c) { setCodeOk(null); return; }
    partnersAPI.checkCode(c).then(({ data }) => {
      if (data.valid) { setCodeOk({ code: data.code, first_name: data.first_name }); try { localStorage.setItem(CODE_KEY, data.code); } catch {} }
      else { setCodeOk(null); setCodeErr("That code isn't valid. Check it with the person who shared it."); }
    }).catch(() => {});
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    let c = (q.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!c) { try { c = localStorage.getItem(CODE_KEY) || ""; } catch {} }
    const p = q.get("pack");
    if (p && CBSE_PACKS.some((x) => x.key === p)) setPack(p);
    if (c) { setCode(c); check(c); }
    partnersAPI.config().then(({ data }) => setFreePaper(data.free_paper_url || null)).catch(() => {});
  }, []);

  const chosen = CBSE_PACKS.find((x) => x.key === pack)!;
  const off = codeOk ? chosen.discount : 0;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const { data } = await partnersAPI.requestPass({ ...f, email: f.email || undefined, pack, code: codeOk?.code || undefined });
      setDone(data);
    } catch (err: any) {
      const d = err.response?.data?.detail;
      setError(typeof d === "string" ? d : "Couldn't send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => { setCopied(t); setTimeout(() => setCopied(""), 1500); });

  if (done) {
    return (
      <div className="card p-6 sm:p-8" role="status">
        <CheckCircle2 size={32} className="text-emerald-600" />
        <h3 className="mt-3 text-xl font-bold text-ink">Almost done: pay ₹{done.amount} by UPI</h3>
        <p className="mt-2 text-ink-muted">
          {done.pack}{done.code ? <> with code <b className="text-ink">{done.code}</b></> : null}. Pay the amount below and add the reference
          in the payment note. We confirm payments within a few hours and send the login on WhatsApp.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Amount</div>
            <div className="mt-1 text-2xl font-bold text-ink">₹{done.amount}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Reference (add it to the payment note)</div>
            <button type="button" onClick={() => copy(done.reference)} className="mt-1 inline-flex items-center gap-2 font-mono text-2xl font-bold text-ink">
              {done.reference} {copied === done.reference ? <Check size={18} className="text-emerald-600" /> : <Copy size={16} className="text-ink-subtle" />}
            </button>
          </div>
        </div>
        {done.accounts.length > 0 ? done.accounts.map((a, i) => (
          <div key={i} className="mt-3 rounded-xl border border-line p-4">
            {a.label && <div className="text-sm font-semibold text-ink">{a.label}</div>}
            <dl className="mt-2 grid gap-1 text-sm">
              {Object.entries(a.details).map(([k, v]) => (
                <div key={k} className="flex flex-wrap gap-2"><dt className="text-ink-muted">{k}:</dt><dd className="font-semibold text-ink">{v}</dd></div>
              ))}
            </dl>
          </div>
        )) : (
          <p className="mt-4 text-sm text-ink-muted">We&apos;ll WhatsApp you our UPI details shortly.</p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-6 p-6 sm:p-8">
      <fieldset>
        <legend className="text-sm font-semibold text-ink">Choose a pack</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {CBSE_PACKS.map((x) => (
            <label key={x.key} className={cn("flex cursor-pointer items-start justify-between gap-3 rounded-xl p-4 ring-1 transition-colors",
              pack === x.key ? "bg-brand-50 ring-2 ring-brand-500" : "ring-line hover:bg-slate-50")}>
              <span className="flex items-start gap-2.5">
                <input type="radio" name="pack" value={x.key} checked={pack === x.key} onChange={() => setPack(x.key)} className="mt-1 accent-brand-600" />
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
        <Button type="submit" size="lg" loading={busy}>Continue to payment</Button>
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
