import Link from "next/link";
import { AlarmClock, ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardList, Lock, Monitor, Shapes, Sigma } from "lucide-react";
import { Button } from "@/components/ui/Button";
import FactValue from "@/components/FactValue";
import ElevenSeriesPrice from "@/components/ElevenSeriesPrice";
import { ELEVEN, ELEVEN_SCHEDULE } from "@/lib/elevenSeries";

// Public page for the Notenix 11+ Mock Series (2027). Everything sits behind enrolment and payment:
// /11-plus-mocks/enrol creates a locked account for the child that opens once the payment is confirmed.

const ENROL = "/11-plus-mocks/enrol";

const FACTS = [
  { label: "Mocks", value: "10 full mocks" },
  { label: "Each mock", value: "4 papers · 1 h 45 min" },
  { label: "First mock", value: "Tue 1 Dec · 8 p.m. UK" },
  { label: "New mock", value: "Every 3 days" },
];

const PAPERS = [
  { icon: BookOpen, t: "English", d: "A comprehension passage, then spelling, punctuation and grammar. 30 questions, 30 minutes." },
  { icon: Sigma, t: "Maths", d: "Arithmetic, fractions, ratio, shape, data and multi-step problems at 11+ level. 30 questions, 30 minutes." },
  { icon: ClipboardList, t: "Verbal Reasoning", d: "Hidden words, codes, letter and number series, word meanings and more. 30 questions, 25 minutes." },
  { icon: Shapes, t: "Non-Verbal Reasoning", d: "Series, analogies, grids and odd one out with shapes and patterns. 24 questions, 20 minutes." },
];

const STEPS = [
  { t: "Enrol and pay", d: "Create your child's Notenix account and pay by bank transfer." },
  { t: "We confirm", d: "Usually within a few hours. We email you when the account is open." },
  { t: "Sit each mock at home", d: `Each mock appears in Tests at ${ELEVEN.opensAt} on its date. Sit the four papers with the timer running.` },
  { t: "See what to work on", d: "Instant marks for every paper, the right answers and an explanation for every question." },
];

const TERMS = [
  "Not affiliated with GL Assessment, any council, consortium or grammar school. All questions are original Notenix material.",
  "The mocks follow the GL style used by most grammar-school areas. Some areas add their own parts (for example a writing task); check your area's test.",
  "Scores are raw marks. Real 11+ results are standardised by age, so no mock can promise a pass or fail.",
  "The account opens only after payment is confirmed. One account per child; sharing logins or questions ends access without a refund.",
  "Full refund before Mock 1 opens, or within 48 hours of enrolling if no mock has been started; none afterwards.",
  "Use a laptop, desktop or tablet. A parent or guardian must enrol a child under 18.",
  "Access ends on 30 September 2027. You must register your child for the 11+ yourself with your council or school.",
];

export default function ElevenPlusMocksPage() {
  const mocks = ELEVEN_SCHEDULE.filter((r) => r.kind === "mock");
  const keyDates = ELEVEN_SCHEDULE.filter((r) => r.kind !== "mock");
  const groups = [{ name: "December · one every 3 days", rows: mocks }];
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="dotted-grid absolute inset-0 opacity-70" />
        <div className="relative mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:py-20">
          <nav aria-label="Breadcrumb" className="text-xs text-ink-subtle">
            <Link href="/" className="hover:text-ink">Notenix</Link> <span className="mx-1">/</span> 11+ Mock Series
          </nav>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">11+ Mock Series · for the September {ELEVEN.year} tests</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
            11+ mocks that build up to <span className="whitespace-nowrap text-brand-600 sm:block">test day</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-muted">
            10 full GL-style mocks, a new one every 3 days: English, Maths, Verbal and Non-Verbal Reasoning, timed on screen
            and marked instantly, with an explanation for every question.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href={ENROL} size="lg">Enrol now <ArrowRight size={18} /></Button>
            <Button href="#schedule" variant="secondary" size="lg">See the schedule</Button>
          </div>
          <p className="mt-3 text-sm text-ink-muted"><ElevenSeriesPrice variant="line" /> · for children in Year 5 now</p>
          <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label} className="rounded-xl border border-line bg-white px-4 py-3">
                <dt className="text-xs font-medium text-ink-subtle">{f.label}</dt>
                <dd className="mt-1 text-sm font-semibold text-ink"><FactValue value={f.value} /></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Papers */}
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Four papers in every mock</h2>
        <p className="mt-2 max-w-2xl text-ink-muted">The same four subjects most grammar-school areas test, at the same pace per question.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {PAPERS.map(({ icon: Icon, t, d }) => (
            <div key={t} className="card flex gap-4 p-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon size={20} /></span>
              <div>
                <h3 className="font-semibold text-ink">{t}</h3>
                <p className="mt-1 text-sm text-ink-muted">{d}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-line bg-slate-50 p-4 text-sm text-ink-muted">
          <Monitor size={18} className="mt-0.5 shrink-0 text-brand-600" />
          <p>Each paper runs with a countdown timer that submits automatically, a question navigator and a review screen. Marks, answers and explanations appear the moment it&apos;s submitted, so you can see straight away which question types to practise next.</p>
        </div>
      </section>

      {/* Schedule */}
      <section id="schedule" className="scroll-mt-20 border-y border-line bg-slate-50/60">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Mock schedule</h2>
          <p className="mt-2 max-w-2xl text-ink-muted">
            A new mock every 3 days through December. Each opens at{" "}
            <b className="font-semibold text-ink">{ELEVEN.opensAt}</b> and stays open until the end of the series, so a missed one can be caught up.
          </p>

          <div className="mt-8 space-y-8">
            {groups.map((g) => (
              <div key={g.name}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-subtle">{g.name}</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {g.rows.map((r) => (
                    <div key={r.title} className="rounded-xl border border-line bg-white p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-ink">{r.title.replace(" · Final mock", "")}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.detail?.includes("Exam") ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700"}`}>
                          {r.detail?.includes("Exam") ? "Exam level" : "Standard"}
                        </span>
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-muted"><CalendarDays size={14} /> {r.day} {r.date} · 8 p.m. UK time</p>
                      {(r.title.includes("Final") || r.detail?.includes("Launch")) && (
                        <p className="mt-1 text-xs font-medium text-brand-600">{r.title.includes("Final") ? "Final mock" : "Launch mock"}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <h3 className="mt-10 text-xs font-semibold uppercase tracking-[0.14em] text-ink-subtle">Key dates</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {keyDates.map((r) => (
              <div key={r.title} className={`rounded-xl border p-4 ${r.kind === "exam" ? "border-brand-200 bg-brand-50" : "border-orange-200 bg-orange-50"}`}>
                <p className={`flex items-center gap-1.5 text-sm font-semibold ${r.kind === "exam" ? "text-brand-700" : "text-orange-700"}`}>
                  <AlarmClock size={14} /> {[r.day, r.date].filter(Boolean).join(" ")}
                </p>
                <p className="mt-1 text-sm text-ink">{r.title}</p>
                {r.kind === "deadline" && <p className="mt-0.5 text-xs text-ink-muted">{r.detail}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works + price */}
      <section className="mx-auto grid max-w-5xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr,22rem]">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">How it works</h2>
          <ol className="mt-6 space-y-5">
            {STEPS.map((s, i) => (
              <li key={s.t} className="flex gap-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <div>
                  <p className="font-semibold text-ink">{s.t}</p>
                  <p className="text-sm text-ink-muted">{s.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="card self-start p-6">
          <p className="text-sm font-semibold text-brand-600">11+ Mock Series</p>
          <div className="mt-3"><ElevenSeriesPrice variant="card" /></div>
          <ul className="mt-5 space-y-2 text-sm text-ink-muted">
            {["10 full mocks, one every 3 days", "English, Maths, Verbal and Non-Verbal Reasoning", "Instant marks and an explanation for every question", "Access until 30 September 2027"].map((x) => (
              <li key={x} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />{x}</li>
            ))}
          </ul>
          <Button href={ENROL} size="lg" className="mt-6 w-full">Enrol now <ArrowRight size={18} /></Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-muted"><Lock size={12} /> Opens once your payment is confirmed</p>
        </div>
      </section>

      {/* Terms */}
      <section id="terms" className="scroll-mt-20 border-t border-line">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
          <h2 className="text-xl font-bold tracking-tight text-ink">Terms in brief</h2>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
            {TERMS.map((t) => <li key={t}>{t}</li>)}
          </ul>
          <p className="mt-4 text-sm text-ink-muted">
            Full terms: <Link href="/terms" className="font-medium text-brand-600 hover:underline">notenix.com/terms</Link> ·{" "}
            <Link href="/refunds" className="font-medium text-brand-600 hover:underline">refunds</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
