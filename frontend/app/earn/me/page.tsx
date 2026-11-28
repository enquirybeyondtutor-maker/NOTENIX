"use client";
import { useEffect, useState } from "react";
import { Wallet, Users, Clock, Award, LogOut, Mail } from "lucide-react";
import { partnersAPI, PARTNER_TOKEN } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Page";
import { Badge } from "@/components/ui/Badge";
import ShareKit from "@/components/ShareKit";
import { formatDate, cn } from "@/lib/utils";

type Me = {
  full_name: string; code: string; college: string; upi_id: string;
  students_paid: number; students_waiting: number; earned_total: number; earned_today: number;
  owed: number; paid_out: number; bonus_every: number; towards_bonus: number;
  certificate_at: number; certificate: boolean;
  referrals: { student: string; pack: string; status: string; commission: number; is_bonus: boolean; payout_status: string | null; created_at: string | null }[];
};

function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { data } = await partnersAPI.login(email);
      setSent(true);
      if (data.dev_code) setCode(data.dev_code); // local testing only
    } catch { setError("Couldn't send the code. Please try again."); }
    finally { setBusy(false); }
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { data } = await partnersAPI.verify(email, code);
      localStorage.setItem(PARTNER_TOKEN, data.token);
      onDone();
    } catch (err: any) { setError(err.response?.data?.detail || "That code didn't work."); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold tracking-tight text-ink">Partner dashboard</h1>
      <p className="mt-2 text-ink-muted">Sign in with the email you used to apply. We&apos;ll email you a 6-digit code.</p>
      {!sent ? (
        <form onSubmit={send} className="card mt-6 space-y-4 p-6">
          <Field label="Email"><Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <Button type="submit" loading={busy} className="w-full"><Mail size={16} /> Email me a code</Button>
        </form>
      ) : (
        <form onSubmit={verify} className="card mt-6 space-y-4 p-6">
          <p className="text-sm text-ink-muted">If <b className="text-ink">{email}</b> belongs to an approved partner, a code is on its way.</p>
          <Field label="6-digit code">
            <Input required inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="text-center font-mono text-lg tracking-[0.4em]" autoComplete="one-time-code" />
          </Field>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Open my dashboard</Button>
          <button type="button" onClick={() => { setSent(false); setCode(""); }} className="w-full text-sm text-ink-muted hover:text-ink">Use a different email</button>
        </form>
      )}
      <p className="mt-6 text-sm text-ink-muted">Not a partner yet? <a href="/earn#apply" className="font-semibold text-brand-600 hover:underline">Apply here</a></p>
    </div>
  );
}

const STATUS: Record<string, { label: string; tone: "success" | "warning" | "neutral" }> = {
  paid: { label: "Paid", tone: "success" }, new: { label: "Waiting for payment", tone: "warning" }, claimed: { label: "Payment being checked", tone: "warning" }, cancelled: { label: "Cancelled", tone: "neutral" },
};

export default function PartnerDashboard() {
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"loading" | "signin" | "ready">("loading");

  const load = () => {
    if (!localStorage.getItem(PARTNER_TOKEN)) { setState("signin"); return; }
    partnersAPI.me().then(({ data }) => { setMe(data); setState("ready"); })
      .catch(() => { localStorage.removeItem(PARTNER_TOKEN); setState("signin"); });
  };
  useEffect(load, []);

  if (state === "loading") return <div className="py-20"><Spinner label="Loading" /></div>;
  if (state === "signin" || !me) return <SignIn onDone={load} />;

  const first = me.full_name.split(" ")[0];
  const left = me.bonus_every - me.towards_bonus;
  const stats = [
    { icon: Wallet, label: "Earned today", value: `₹${me.earned_today}` },
    { icon: Wallet, label: "Earned in total", value: `₹${me.earned_total}` },
    { icon: Users, label: "Students paid", value: String(me.students_paid) },
    { icon: Clock, label: "Waiting for payment", value: String(me.students_waiting) },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Hi {first}!</h1>
          <p className="mt-1 text-ink-muted">Your code is <b className="font-mono text-ink">{me.code}</b>. Payouts go to <b className="text-ink">{me.upi_id}</b>.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => { localStorage.removeItem(PARTNER_TOKEN); setMe(null); setState("signin"); }}>
          <LogOut size={14} /> Sign out
        </Button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle"><s.icon size={14} /> {s.label}</div>
            <div className="mt-2 text-2xl font-bold text-ink">{s.value}</div>
          </div>
        ))}
      </div>
      {me.owed > 0 && (
        <p className="mt-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <b>₹{me.owed}</b> is in tonight&apos;s payout to {me.upi_id}. ₹{me.paid_out} has been sent so far.
        </p>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-[#0B1F3A] p-6 text-white">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">Next double payout</span>
            <span className="text-slate-300">{me.towards_bonus} of {me.bonus_every} students</span>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
            {Array.from({ length: me.bonus_every }).map((_, n) => (
              <span key={n} className={cn("h-2.5 rounded-full", n < me.towards_bonus ? "bg-[#F2B84B]" : "bg-white/15")} />
            ))}
          </div>
          <p className="mt-3 text-sm text-slate-300">
            {left === 1 ? "Your next student pays you " : `${left} more students and your ${me.bonus_every}th pays you `}
            <b className="text-[#F2B84B]">double</b>.
          </p>
        </div>
        <div className="card p-6">
          <div className="flex items-center gap-2 font-semibold text-ink"><Award size={18} className="text-brand-600" /> Campus Ambassador certificate</div>
          <div className="mt-3 h-2.5 rounded-full bg-slate-100">
            <div className="h-2.5 rounded-full bg-brand-600" style={{ width: `${Math.min(100, (me.students_paid / me.certificate_at) * 100)}%` }} />
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            {me.certificate ? "You've earned it!" : `${me.students_paid} of ${me.certificate_at} students. ${me.certificate_at - me.students_paid} to go.`}
          </p>
          {me.certificate && <Button href="/earn/certificate" size="sm" className="mt-3"><Award size={14} /> Download certificate</Button>}
        </div>
      </div>

      <div id="share" className="mt-10 scroll-mt-20">
        <h2 className="text-lg font-bold text-ink">What to send</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Ready-made messages with your code and link already in. Copy one or send it straight on WhatsApp, and make it
          sound like you. Download the poster for your WhatsApp status.
        </p>
        <div className="mt-4"><ShareKit initialCode={me.code} /></div>
      </div>

      <h2 className="mt-10 text-lg font-bold text-ink">Your students</h2>
      {me.referrals.length === 0 ? (
        <p className="card mt-3 p-6 text-sm text-ink-muted">No one has used your code yet. Send your first message above!</p>
      ) : (
        <div className="card mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-ink-subtle">
              <tr><th className="px-4 py-3 font-semibold">Student</th><th className="px-4 py-3 font-semibold">Pack</th><th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">You earn</th></tr>
            </thead>
            <tbody>
              {me.referrals.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-4 py-3 font-medium text-ink">{r.student}</td>
                  <td className="px-4 py-3 text-ink-muted">{r.pack}</td>
                  <td className="px-4 py-3 text-ink-muted">{r.created_at ? formatDate(r.created_at) : ""}</td>
                  <td className="px-4 py-3"><Badge tone={STATUS[r.status]?.tone || "neutral"}>{STATUS[r.status]?.label || r.status}</Badge></td>
                  <td className="px-4 py-3 text-right font-semibold text-ink">
                    {r.status === "paid" ? <>₹{r.commission}{r.is_bonus && <span className="ml-1.5 text-xs text-amber-700">double</span>}{r.payout_status === "paid_out" && <span className="block text-xs font-normal text-emerald-700">sent</span>}</> : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
