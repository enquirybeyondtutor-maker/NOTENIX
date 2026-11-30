"use client";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { MATHS27, MATHS27_COURSES, seasonPrice } from "@/lib/maths2027";

// The GCSE / IGCSE Maths 2027 course offer, shown on /gcse-maths and /igcse-maths.
// The price is worked out after mount so a cached page never shows a stale early-bird price.
export default function Maths2027Offer({ slug }: { slug: string }) {
  const c = MATHS27_COURSES[slug];
  const [p, setP] = useState<{ amount: number; early: boolean } | null>(null);
  useEffect(() => setP(seasonPrice()), []);
  if (!c) return null;
  const enrol = `/maths-2027/${c.slug}`;
  return (
    <section id="course-2027" className="scroll-mt-20 border-b border-line bg-brand-50/60">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">{c.board} · exams summer 2027</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">The {c.name}: a marked mock every Sunday</h2>
          <ul className="mt-4 space-y-2">
            {[`${c.tests}, marked instantly.`, `A Sunday mock: ${c.mock}, marked by a tutor with feedback by Tuesday.`,
              "Extra practice on request, up to 2 sets a week.", "A monthly progress report for parents."].map((x) => (
              <li key={x} className="flex gap-2 text-sm leading-relaxed text-ink-muted">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-600" /> {x}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-muted">First Sunday mock: {MATHS27.firstMock}. Runs until the exams.</p>
        </div>
        <div className="card w-full shrink-0 p-6 lg:w-80">
          {p ? (
            <>
              <p className="flex items-baseline gap-2">
                <span className="text-4xl font-bold tracking-tight text-ink">£{p.amount}</span>
                {p.early && <span className="text-lg text-ink-subtle line-through">£{MATHS27.seasonPrice}</span>}
                <span className="text-sm text-ink-muted">for the season</span>
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                {p.early ? <>Early-bird price if you join by {MATHS27.earlyLabel}, </> : null}or £{MATHS27.monthPrice} a month
              </p>
            </>
          ) : <span className="inline-block h-10 w-48 animate-pulse rounded bg-brand-100" />}
          <Button href={enrol} size="lg" className="mt-5 w-full">Join the course <ArrowRight size={18} /></Button>
        </div>
      </div>
    </section>
  );
}
