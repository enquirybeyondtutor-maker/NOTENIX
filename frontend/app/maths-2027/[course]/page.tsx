"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Landmark, Lock, ShieldCheck } from "lucide-react";
import { seriesAPI } from "@/lib/api";
import { PageContainer, Spinner } from "@/components/ui/Page";
import { Button } from "@/components/ui/Button";
import { Input, Select, Field } from "@/components/ui/Input";
import PayLink from "@/components/PayLink";
import { type Account, useCountry, useRates, pickAccounts, priceFor, countryName } from "@/lib/country";
import { MATHS27, MATHS27_COURSES } from "@/lib/maths2027";
import PayerDetailsFields from "@/components/PayerDetailsFields";
import NotenixIdPreview from "@/components/NotenixIdPreview";
import PayMethodChoice, { type PayMethod } from "@/components/PayMethodChoice";
import FinishOnlinePay from "@/components/FinishOnlinePay";
import { ONLINE_VIA, useOnlinePay, payOnline, payError, onlinePrice } from "@/lib/razorpay";

// Enrol & pay for the GCSE / IGCSE Maths 2027 course (season or one month). The account is created
// locked; an admin confirms the payment in /admin/requests, which opens the course (backend/services/maths_2027.py).

type Plan = "season" | "month";
type Info = {
  name: string; board: string; accounts: Account[]; closed: boolean;
  pay_links: Record<Plan, string>;
  season: { amount: number; full: number; early: boolean };
  month: { amount: number; days: number };
};

export default function Maths2027Enrol() {
  const slug = String(useParams()?.course || "");
  const course = MATHS27_COURSES[slug];
  const [info, setInfo] = useState<Info | null>(null);
  const [loadError, setLoadError] = useState("");
  const [plan, setPlan] = useState<Plan>("season");
  const [form, setForm] = useState({ full_name: "", email: "", password: "", paid_via: "", payer_name: "", payer_note: "", payer_dob: "", payer_country: "" });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ reference: string; login_id: string; email: string; online?: boolean; paid?: boolean } | null>(null);
  const country = useCountry();
  const onlineOn = useOnlinePay();
  const [method, setMethod] = useState<PayMethod>("online");
  const online = onlineOn && method === "online";
  const rates = useRates();

  useEffect(() => {
    if (!course) return;
    seriesAPI.maths27(slug).then((r) => setInfo(r.data)).catch(() => setLoadError("Couldn't load the checkout. Please refresh the page."));
  }, [slug, course]);
  useEffect(() => {
    if (!info) return;
    const { shown } = pickAccounts(info.accounts, country);
    if (shown[0]) setForm((f) => ({ ...f, paid_via: f.paid_via || shown[0].label }));
  }, [info, country]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agree) { setError("Please confirm you've read the terms."); return; }
    setBusy(true); setError("");
    try {
      const { data } = await seriesAPI.maths27Enrol(slug, { plan, ...form,
        ...(online ? { paid_via: ONLINE_VIA, payer_name: form.payer_name || form.full_name, payer_note: "" } : {}) });
      const d = { reference: data.reference, login_id: data.login_id, email: data.email, online };
      setDone(d);
      window.scrollTo({ top: 0 });
      if (online && (await payOnline(data.reference, country)) === "paid") setDone({ ...d, paid: true });
    } catch (err: any) {
      setError(payError(err, "Couldn't send that. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!course) return <PageContainer className="max-w-xl"><p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">We couldn&apos;t find that course. <Link href="/gcse-maths" className="font-medium underline">GCSE Maths</Link> · <Link href="/igcse-maths" className="font-medium underline">IGCSE Maths</Link></p></PageContainer>;
  if (loadError) return <PageContainer className="max-w-xl"><p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{loadError}</p></PageContainer>;
  if (!info) return <Spinner label="Loading checkout…" />;

  const amount = plan === "season" ? info.season.amount : info.month.amount;
  const gbp = `£${amount}`;
  const payLink = info.pay_links[plan];
  const { shown, local } = pickAccounts(info.accounts, country);
  const bankPrice = local ? priceFor(amount, shown[0], rates) : gbp;
  const price = online ? onlinePrice(amount, country, rates) : bankPrice;

  if (done && done.online && !done.paid) {
    return (
      <PageContainer className="max-w-xl">
        <FinishOnlinePay reference={done.reference} price={price} what={`the ${course.name}`} country={country}
          onPaid={() => setDone({ ...done, paid: true })} />
      </PageContainer>
    );
  }

  if (done) {
    return (
      <PageContainer className="max-w-xl">
        <div className="card p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={28} /></span>
          <h1 className="mt-4 text-2xl font-bold text-ink">{done.paid ? "You're enrolled and paid" : <>You&apos;re enrolled: payment being checked</>}</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Reference <b className="font-mono text-ink">{done.reference}</b>. {done.paid
              ? <>Thank you: your course is open and we&apos;ve emailed <b className="text-ink">{done.email}</b> a receipt.</>
              : <>We match your payment, usually within a few hours,
            then email <b className="text-ink">{done.email}</b>. Your course opens as soon as it&apos;s confirmed.</>}
          </p>
          <div className="mx-auto mt-5 max-w-sm rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-left text-sm">
            <p className="font-semibold text-ink">Your Notenix login</p>
            <p className="mt-2 text-ink-muted">User ID</p>
            <p className="font-mono text-base font-semibold text-ink">{done.login_id}</p>
            <p className="mt-2 text-ink-muted">Password: the one you just chose.</p>
            <p className="mt-2 text-xs text-ink-muted">Save this user ID: you sign in with it, not your email.</p>
          </div>
          <Button href="/login" variant="secondary" className="mt-6">Sign in</Button>
        </div>
      </PageContainer>
    );
  }

  const plans: { key: Plan; title: string; price: string; note: string }[] = [
    { key: "season", title: "Whole season", price: `£${info.season.amount}`,
      note: info.season.early ? `Early-bird price until ${MATHS27.earlyLabel}, then £${info.season.full}. Until the summer 2027 exams.` : "One payment, until the summer 2027 exams." },
    { key: "month", title: "Monthly", price: `£${info.month.amount} a month`, note: `${info.month.days} days at a time. Pay again here each month.` },
  ];

  return (
    <PageContainer className="max-w-3xl">
      <p className="text-sm font-semibold text-brand-600"><Link href={`/${course.examSlug}#course-2027`} className="hover:underline">{course.name} · {course.board}</Link></p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Join the {course.name}</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {course.tests}, {course.mock}, extra practice on request and a monthly report for parents. First Sunday mock: {MATHS27.firstMock}.
        Your account opens once your payment is confirmed.
      </p>
      {info.closed && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Enrolment for this course has closed.</p>}

      <form onSubmit={submit} className="mt-6 space-y-6">
        <fieldset className="card space-y-3 p-6">
          <legend className="sr-only">Choose a plan</legend>
          <h2 className="font-semibold text-ink">1. Choose a plan</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {plans.map((p) => (
              <label key={p.key} className={`cursor-pointer rounded-xl border p-4 ${plan === p.key ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-500" : "border-line"}`}>
                <input type="radio" name="plan" value={p.key} checked={plan === p.key} onChange={() => setPlan(p.key)} className="sr-only" />
                <span className="block text-sm font-semibold text-ink">{p.title}</span>
                <span className="mt-1 block text-2xl font-bold tracking-tight text-ink">{p.price}</span>
                <span className="mt-1 block text-xs text-ink-muted">{p.note}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="card space-y-4 p-6">
          <h2 className="font-semibold text-ink">2. Your Notenix account</h2>
          <Field label="Student's full name"><Input required value={form.full_name} onChange={set("full_name")} placeholder="e.g. Priya Patel" /></Field>
          <Field label="Email" hint="We send your confirmation and updates here. Your Notenix user ID is made from your name, e.g. priya@notenix.com.">
            <Input required type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" /></Field>
          <NotenixIdPreview name={form.full_name} />
          <Field label="Choose a password" hint="At least 8 characters. Already have a Notenix account? Use its email and password.">
            <Input required type="password" minLength={8} value={form.password} onChange={set("password")} />
          </Field>
        </div>

        <div className="card space-y-4 p-6">
          <h2 className="flex items-center gap-2 font-semibold text-ink"><Landmark size={16} /> 3. Pay {price}</h2>
          {onlineOn && <PayMethodChoice value={method} onChange={setMethod} country={country} />}
          {online ? (
            <p className="text-sm text-ink-muted">After you press the button below, a secure Razorpay window opens to take the payment. We never see your card details.</p>
          ) : (<>
          {payLink && <PayLink href={payLink} label={`Pay ${local ? "by card" : `${gbp} now`}`}
            hint={local ? `Card or Apple/Google Pay through Wise. Charged as ${gbp}; your bank converts it.` : undefined} />}
          {payLink && shown.length > 0 && <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Or pay by bank transfer</p>}
          {shown.length === 0 && !payLink && (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-ink-muted">Bank details aren&apos;t set up yet. Email support@notenix.com and we&apos;ll send them.</p>
          )}
          {shown.map((a) => (
            <div key={a.label} className={`space-y-3 rounded-lg border p-4 ${local ? "border-brand-300 bg-brand-50/40" : "border-line"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{a.label}</p>
                {local && <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">For {countryName(country)}</span>}
              </div>
              {local && <p className="text-sm text-ink">Send <b>{priceFor(amount, a, rates)}</b></p>}
              <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
                {Object.entries(a.details).map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-ink-muted">{k}</dt><dd className="font-mono text-ink">{v}</dd></div>
                ))}
              </dl>
              {a.note && <p className="text-xs text-ink-subtle">{a.note}</p>}
            </div>
          ))}
          <p className="text-xs text-ink-muted">Pay exactly {bankPrice}, then fill in the details below so we can match your payment.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {shown.length > 1 && (
              <Field label="Account you paid into">
                <Select value={form.paid_via} onChange={set("paid_via")}>{shown.map((a) => <option key={a.label}>{a.label}</option>)}</Select>
              </Field>
            )}
            <Field label="Name of the person who paid"><Input required value={form.payer_name} onChange={set("payer_name")} placeholder="e.g. R Patel" /></Field>
            <PayerDetailsFields country={form.payer_country} dob={form.payer_dob}
              onCountry={(v) => setForm((f) => ({ ...f, payer_country: v }))} onDob={(v) => setForm((f) => ({ ...f, payer_dob: v }))} />
            <Field label="Wise or bank reference" hint="Optional: helps us find it faster.">
              <Input value={form.payer_note} onChange={set("payer_note")} placeholder="e.g. HSBC, ref 48213" />
            </Field>
          </div>
          </>)}
        </div>

        <label className="flex items-start gap-2 text-sm text-ink-muted">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
          <span>I understand: the course opens after the payment is confirmed, one account per student, a full refund within 7 days of paying,
            and predicted grades are estimates.</span>
        </label>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button type="submit" loading={busy} disabled={info.closed} className="w-full"><Lock size={15} /> {online ? <>Enrol and pay {price}</> : <>I&apos;ve paid {price} · enrol me</>}</Button>
        <p className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
          <ShieldCheck size={13} /> {online ? "Payments are processed securely by Razorpay." : "We never ask for card numbers or bank passwords."}
        </p>
      </form>
    </PageContainer>
  );
}
