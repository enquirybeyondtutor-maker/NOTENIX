import type { Metadata } from "next";
import { CheckCircle2, FileText, PenLine, ClipboardList, Layers, LineChart, ChevronDown, Download, Camera, UserCheck, Clock } from "lucide-react";
import { SITE } from "@/lib/site";
import CbsePassForm from "@/components/earn/CbsePassForm";
import { MARKED_PER_COURSE } from "@/lib/cbse";

export const metadata: Metadata = {
  title: "CBSE Class 10 & 12 Board Pass: past papers marked by tutors",
  description:
    "CBSE Class 10 (Maths, Science) and Class 12 (Physics, Chemistry, Maths, Biology) board prep: official sample papers and marking schemes, papers marked by tutors against the CBSE scheme, and practice until the 2027 boards. Pay with Google Pay.",
  alternates: { canonical: `${SITE}/boards` },
};

const INCLUDED: { icon: typeof FileText; title: string; desc: string; soon?: boolean }[] = [
  { icon: FileText, title: "Past paper library", desc: "Every official CBSE sample paper with its marking scheme for your subjects (2025-26 and 2024-25), in one place." },
  { icon: PenLine, title: `${MARKED_PER_COURSE} papers marked by a tutor, per subject`, desc: "Sit a full paper at home, upload photos of your answers, and a tutor marks it step by step against the official CBSE marking scheme." },
  { icon: ClipboardList, title: "Feedback that tells you what to fix", desc: "Your mark for the paper, where you lost marks, and the 2 or 3 chapters to work on next." },
  { icon: Layers, title: "Board-pattern mock papers", desc: "Full papers in the 2027 pattern, Sections A to E, with case-based and competency questions.", soon: true },
  { icon: CheckCircle2, title: "Chapter-wise practice", desc: "MCQs, assertion-reason and case-based questions for every chapter, with instant marks and worked answers.", soon: true },
  { icon: LineChart, title: "All your progress in one place", desc: "Every marked paper and its feedback saved in your account, so you can see how you're improving." },
];

const STEPS = [
  { icon: Download, title: "Open a paper", desc: "Pick an official sample paper from your Board prep page." },
  { icon: Clock, title: "Sit it like the real exam", desc: "3 hours, closed book, on paper at home." },
  { icon: Camera, title: "Upload your answers", desc: "Photograph every page in order and upload them." },
  { icon: UserCheck, title: "A tutor marks it", desc: "Against the official CBSE marking scheme, with written feedback." },
];

const SUBJECTS = [
  ["Class 10: Maths or Science", "One subject of your choice", "₹499"],
  ["Class 10: Maths + Science", "Both subjects (Maths Standard and Basic papers included)", "₹799"],
  ["Class 12: one subject", "Physics, Chemistry, Maths or Biology", "₹599"],
  ["Class 12: PCM or PCB", "Physics, Chemistry and Maths or Biology", "₹1,199"],
];

const FAQ: [string, string][] = [
  ["How do I pay?", "With Google Pay, or any UPI app (PhonePe, Paytm, BHIM). After you fill in the form, tap Pay with Google Pay on your phone, or scan the QR code on a computer. The amount and reference are filled in for you."],
  ["When do we get the login?", "We check payments every day from 9 am to 9 pm and usually confirm within a few hours. The student's Notenix login is sent on WhatsApp (and by email if you gave one)."],
  ["How long does the pass last?", "Until 15 April 2027, after the last Class 12 board paper."],
  ["Which papers can be marked?", `Any ${MARKED_PER_COURSE} papers per subject from the library, in any order. Each is marked against the official CBSE marking scheme.`],
  ["Is it for Maths Standard or Basic?", "Both. The Class 10 Maths library has the Standard and the Basic papers, so students can practise the one they're sitting."],
  ["I have a referral code. Where do I use it?", "Type it in the Referral code box, or open the link your friend sent: it applies the code for you, with money off your pack."],
];

export default function BoardsPage() {
  return (
    <div>
      <section className="bg-[#0B1F3A] text-white">
        <div className="mx-auto max-w-5xl px-5 py-14 sm:px-6 sm:py-16">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#F2B84B]">CBSE boards 2027 · Class 10 & 12</span>
          <h1 className="mt-3 max-w-3xl text-[2.3rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
            Practise real board papers. <span className="text-[#F2B84B]">Get them marked by a tutor.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">
            The Notenix Board Pass: official CBSE papers, marked step by step against the CBSE marking scheme, so you know
            exactly where marks are lost before the real exam.
          </p>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
            {["From ₹499", "Pay with Google Pay", "Valid until 15 April 2027"].map((t) => (
              <span key={t} className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[#F2B84B]" /> {t}</span>
            ))}
          </div>
          <a href="#get" className="mt-8 inline-flex items-center rounded-xl bg-[#F2B84B] px-6 py-3.5 font-bold text-[#0B1F3A] transition-colors hover:bg-[#FFD58A]">
            Get the Board Pass
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-14 sm:px-6">
        <span className="eyebrow">What you get</span>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Everything in the Board Pass</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INCLUDED.map((x) => (
            <div key={x.title} className="card p-6">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600"><x.icon size={18} /></span>
                {x.soon && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Coming soon</span>}
              </div>
              <h3 className="mt-4 font-bold text-ink">{x.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{x.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-16">
          <span className="eyebrow">Tutor marking</span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">How a marked paper works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 lg:flex-col">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#0B1F3A] text-[#F2B84B]"><s.icon size={18} /></span>
                <div>
                  <div className="text-xs font-bold text-ink-subtle">STEP {i + 1}</div>
                  <div className="font-semibold text-ink">{s.title}</div>
                  <p className="text-sm text-ink-muted">{s.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-16">
          <span className="eyebrow">Packs</span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">Choose your subjects</h2>
          <div className="mt-6 overflow-hidden rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <tbody>
                {SUBJECTS.map(([p, what, price]) => (
                  <tr key={p} className="border-t border-line first:border-t-0">
                    <td className="px-4 py-3.5 font-semibold text-ink">{p}</td>
                    <td className="hidden px-4 py-3.5 text-ink-muted sm:table-cell">{what}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-ink">{price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-ink-muted">Have a referral code? You get money off at checkout.</p>
        </div>
      </section>

      <section id="get" className="scroll-mt-20 bg-slate-50 py-14">
        <div className="mx-auto max-w-3xl px-5 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-ink">Get the Board Pass</h2>
          <p className="mt-2 text-ink-muted">Pay once with Google Pay. The login comes on WhatsApp.</p>
          <div className="mt-6"><CbsePassForm /></div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-14 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-ink">Questions</h2>
        <div className="mt-6 divide-y divide-line rounded-xl border border-line bg-white">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
                {q}
                <ChevronDown size={18} className="shrink-0 text-ink-subtle transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
