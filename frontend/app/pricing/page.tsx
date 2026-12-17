import { Check, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import LocalPrice from "@/components/LocalPrice";
import type { Plan as PricePlan } from "@/lib/country";
import { MATHS27 } from "@/lib/maths2027";
import Ks3YearPrices from "@/components/Ks3YearPrices";

// Yearly prices. Keep in step with backend/services/pricing.py
// (GCSE_PRICES, services/maths_2027.py SEASON_PRICE / MONTH_PRICE, GCSE_BUNDLE_PRICES, SAT_PRICES, KS3_PRICES / KS3_LIST_PRICES by year), config.revision_price and services/doubt.py.
type Plan = {
  name: string; who: string; gbp: number; plan?: PricePlan; per: string; from?: boolean; tag?: string; ks3?: boolean;
  includes: string[]; pay: string; cta: string; href: string; more?: { label: string; href: string };
};

const PLANS: Plan[] = [
  {
    name: "GCSE, one subject", who: "Year 10 and 11 students taking GCSE Maths, Biology, Chemistry or Physics (AQA, Edexcel, OCR).",
    gbp: 99, plan: "gcse", per: "/ year",
    includes: [
      "Self-study: you practise, Notenix marks it instantly",
      "Free diagnostic test with a 9–1 grade estimate and a skill map",
      "Topic drills for every skill, with worked explanations",
      "Two full practice papers, timed and marked instantly",
      "Tutor-marked past papers on request, with written feedback",
    ],
    pay: "One payment, one subject, 12 months of access. Card or bank transfer, from any country.",
    cta: "Buy one GCSE subject", href: "/revision/checkout?course=gcse-maths",
    more: { label: "Try the free GCSE diagnostic", href: "/gcse-maths/diagnostic" },
  },
  {
    name: "GCSE, all four subjects", who: "Students taking GCSE Maths and the three separate sciences.",
    gbp: 349, plan: "bundle", per: "/ year", tag: "Save £47",
    includes: [
      "Self-study, like the one-subject plan, for Maths, Biology, Chemistry and Physics",
      "One payment unlocks all four courses at once",
      "£47 less than buying the four subjects one by one (£396)",
    ],
    pay: "One payment, 12 months of access to all four. Card or bank transfer, from any country.",
    cta: "Buy all four GCSEs", href: "/revision/checkout?course=gcse-bundle",
  },
  {
    name: "Maths 2027 course (tutor-led)", who: "GCSE or IGCSE Maths students sitting the exams in summer 2027 who want a tutor to mark their work every week.",
    gbp: MATHS27.seasonPrice, per: "/ season", tag: "Tutor-marked every week",
    includes: [
      "A full mock paper every Sunday, marked by a tutor with written feedback",
      "A test on every topic of the course",
      "Extra practice on the topics each mock shows are weak",
      "A progress report for parents every month",
      "Edexcel GCSE Maths (Higher) or Edexcel IGCSE Maths A (Higher)",
    ],
    pay: `One payment until the summer 2027 exams, or £${MATHS27.monthPrice} a month. Card or bank transfer.`,
    cta: "Join GCSE Maths 2027", href: "/maths-2027/gcse",
    more: { label: "Join IGCSE Maths 2027 instead", href: "/maths-2027/igcse" },
  },
  {
    name: "SAT", who: "Students preparing for the digital SAT, anywhere in the world.",
    gbp: 99, plan: "sat", per: "/ year",
    includes: [
      "Full-length adaptive practice tests that work like the real digital SAT",
      "Score reports with your estimated SAT score and weakest skills",
      "Skill drills with worked explanations for Reading & Writing and Maths",
      "Access until the end of your SAT day",
    ],
    pay: "One payment, access until your SAT day. Card or bank transfer, from any country.",
    cta: "Buy SAT", href: "/revision/checkout?course=sat",
    more: { label: "Start with a free SAT diagnostic", href: "/sat" },
  },
  {
    name: "Any other course", who: "IGCSE, A-Level, TMUA, ESAT, TARA, HSC, VCE, QCE, WACE and NCEA students.",
    gbp: 149, plan: "normal", per: "/ year per course",
    includes: [
      "Practice papers and topic questions for your course",
      "Revision notes and worksheets",
      "Tutor-marked mocks on request, with written feedback",
      "Grade estimates and topic-by-topic progress reports",
    ],
    pay: "One payment per course, 12 months of access. Card or bank transfer.",
    cta: "Choose your course", href: "/revision/checkout",
  },
  {
    name: "KS3 (Years 7 to 9)", who: "Parents of students in Years 7, 8 and 9 who want regular checks on progress.",
    gbp: 169, per: "/ year", ks3: true,   // priced by year group: shown by Ks3YearPrices
    includes: [
      "A timed test in Maths, Science and English every half-term",
      "Plus one extra subject of your choice: French, Spanish or German",
      "Homework help from Beyond Tutors tutors",
      "KS3 notes for every topic",
      "A progress report for parents every month",
    ],
    pay: "Starts with a free one-week trial; continue for a year only if you want to.",
    cta: "Start the free trial", href: "/ks3/trial",
    more: { label: "How Notenix KS3 works", href: "/ks3" },
  },
  {
    name: "Ask a Tutor", who: "Any student stuck on homework who wants a tutor's step-by-step answer.",
    gbp: 25, plan: "doubt", per: "/ 30 days", from: true,
    includes: [
      "30 days: up to 20 questions, answered step by step by a tutor (£25)",
      "Plus, 30 days: up to 50 questions and two live 30-minute calls with a tutor (£49)",
      "A whole year: up to 20 questions every month (£149)",
    ],
    pay: "Starts with a free 7-day trial (5 questions). No auto-renewal.",
    cta: "Try Ask a Tutor free", href: "/ask-a-tutor",
  },
];

export default function Pricing() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <span className="eyebrow">Pricing</span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Simple yearly pricing
        </h1>
        <p className="mt-4 text-lg text-ink-muted">
          From <LocalPrice gbp={99} plan="gcse" /> a year: GCSE <LocalPrice gbp={99} plan="gcse" />, SAT <LocalPrice gbp={99} plan="sat" />, other courses <LocalPrice gbp={149} plan="normal" />, all four GCSEs <LocalPrice gbp={349} plan="bundle" />.
          <br />Want a tutor to mark a mock every week? The GCSE or IGCSE Maths 2027 course is <LocalPrice gbp={MATHS27.seasonPrice} /> for the season.
        </p>
      </div>

      <section id="all-prices" className="mx-auto mt-12 max-w-4xl scroll-mt-24">
        <h2 className="text-2xl font-bold tracking-tight text-ink">Choose your plan</h2>
        <p className="mt-2 text-sm text-ink-muted">
          The exact amount in your currency is shown before you pay, and nothing renews automatically.
        </p>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {PLANS.map((p) => (
            <div key={p.name} className="card flex flex-col p-6">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-ink">{p.name}</h3>
                {p.tag && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">{p.tag}</span>}
              </div>
              {p.ks3 ? <Ks3YearPrices /> : (
                <div className="mt-2 flex flex-wrap items-baseline gap-1">
                  {p.from && <span className="text-sm text-ink-subtle">from</span>}
                  <LocalPrice gbp={p.gbp} plan={p.plan} className="text-3xl font-bold text-ink" subClassName="text-xs text-ink-subtle" />
                  <span className="text-sm text-ink-subtle">{p.per}</span>
                </div>
              )}
              <p className="mt-2 text-sm text-ink-muted">{p.who}</p>
              <ul className="mt-4 flex-1 space-y-2">
                {p.includes.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-ink-muted">
                    <Check size={15} className="mt-0.5 shrink-0 text-brand-600" /> {f}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-ink-subtle">{p.pay}</p>
              <Button href={p.href} className="mt-4 w-full">{p.cta} <ArrowRight size={16} /></Button>
              {p.more && (
                <a href={p.more.href} className="mt-2 text-center text-sm font-medium text-brand-600 hover:text-brand-700">{p.more.label}</a>
              )}
            </div>
          ))}
        </div>
      </section>

      <p className="mt-8 text-center text-sm text-ink-muted">
        Already have a login? <a href="/login" className="font-semibold text-brand-600 hover:text-brand-700">Sign in</a>
      </p>
    </div>
  );
}
