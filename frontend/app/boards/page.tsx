import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { SITE } from "@/lib/site";
import CbsePassForm from "@/components/earn/CbsePassForm";

export const metadata: Metadata = {
  title: "CBSE Class 10 & 12 Board Pass: full board papers with instant marks",
  description:
    "Practise full CBSE Class 10 and 12 board papers in the latest pattern, with instant marks, a worked answer for every question and progress reports for parents. Until the 2027 board exams.",
  alternates: { canonical: `${SITE}/boards` },
};

const FEATURES = [
  ["Full board papers", "in the latest CBSE pattern, including case-based and competency questions"],
  ["Instant marks", "with a worked answer for every question"],
  ["Progress reports for parents", "so you can see what to work on next"],
  ["A full timed paper every week", "from January until the exam"],
];

export default function CbsePage() {
  return (
    <div>
      <section className="bg-[#0B1F3A] text-white">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-16">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#F2B84B]">CBSE boards 2027</span>
          <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Practise full board papers. <span className="text-[#F2B84B]">Walk in ready.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">
            The Notenix Board Pass for CBSE Class 10 and 12: real exam practice with instant marks, from now until the boards.
          </p>
          <ul className="mt-7 grid max-w-3xl gap-3 sm:grid-cols-2">
            {FEATURES.map(([b, rest]) => (
              <li key={b} className="flex gap-3 text-sm text-slate-300">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#F2B84B]" /><span><b className="text-white">{b}</b> {rest}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-ink">Get the Board Pass</h2>
        <p className="mt-2 text-ink-muted">Pay once by UPI. The pass runs until the 2027 board exams.</p>
        <div className="mt-6"><CbsePassForm /></div>
      </section>
    </div>
  );
}
