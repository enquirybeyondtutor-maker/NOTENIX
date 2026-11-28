import type { Metadata } from "next";
import { UserPlus, Share2, Wallet, CheckCircle2, ArrowRight, Check, Award, ChevronDown } from "lucide-react";
import { SITE } from "@/lib/site";
import PartnerForm from "@/components/PartnerForm";
import ShareKit from "@/components/ShareKit";
import { BoardCountdown, EarningsCalculator, Leaderboard } from "@/components/earn/EarnWidgets";
import { CERTIFICATE_AT } from "@/lib/cbse";

const FAQ: [string, string][] = [
  ["Do I need to be in college?", "No. Most partners are college students, but anyone 18 or older with a UPI ID can join."],
  ["Is there a joining fee or a target?", "No fee and no target. Refer one student or fifty. You earn for every student who pays."],
  ["When exactly do I get paid?", "Once a student's payment reaches us and is confirmed, your earning is added to that evening's payout. We send payouts by UPI by 8 pm and email you when it's sent."],
  ["What if a parent forgets to enter my code?", "Send them the link from your share messages: it fills in your code for them. If they still forget, ask them to WhatsApp us with your code before they pay."],
  ["Can I refer students in other cities?", "Yes. Notenix is online, so any CBSE Class 10 or 12 student in India can join with your code."],
  ["How does the double payout work?", "Every 5th student who pays with your code earns you double: refer 5, get paid for 6; refer 10, get paid for 12. It keeps going and counts for the whole board season."],
  ["Can I use my own code?", "No. Codes are for people you refer. A code used by its own partner, or on their own number or email, isn't accepted."],
  ["Do I pay tax on what I earn?", "What you earn is your income. Most students earn well under the tax-free limit, but keep a note of your payouts. We keep a record of every payment we send you."],
  ["How do I see my earnings?", "Open your dashboard at notenix.com/earn/me and sign in with your email. You'll see every student, what you've earned today and in total, and your next double payout."],
];

export const metadata: Metadata = {
  title: "Earn with Notenix: Campus Partners",
  description:
    "College students: share your Notenix code with CBSE Class 10 and 12 students and earn ₹75–₹200 for every student who joins, paid to your UPI the same day.",
  alternates: { canonical: `${SITE}/earn` },
};

const STEPS = [
  { icon: UserPlus, title: "Get your code", desc: "Apply below. Once approved, we email you your own code, like RAHUL47." },
  { icon: Share2, title: "Share it", desc: "With CBSE Class 10 and 12 students you know: siblings, cousins, neighbours, juniors, tuition kids." },
  { icon: Wallet, title: "Get paid today", desc: "When a student joins Notenix with your code, you're paid to your UPI by 8 pm the same day." },
];

const PAYOUTS = [
  { pack: "Class 10: Maths or Science", earn: "₹75" },
  { pack: "Class 10: Maths + Science", earn: "₹150" },
  { pack: "Class 12: one subject", earn: "₹100" },
  { pack: "Class 12: PCM or PCB", earn: "₹200" },
];

const RULES = [
  "You're paid once the student's payment reaches us and is confirmed.",
  "Payouts go out once a day, by 8 pm, to the UPI ID you give us.",
  "Every 5th student pays double: refer 5, get paid for 6; refer 10, get paid for 12. It keeps going, and counts for the whole board season.",
  "Your own code can't be used for yourself or your own account.",
  "Your code never changes, so posts and messages you've shared keep working.",
];

export default function EarnPage() {
  return (
    <div>
      <section className="relative overflow-hidden bg-[#0B1F3A] text-white">
        {/* faint dot grid + one warm glow behind the payout cards */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 top-10 h-[520px] w-[520px] rounded-full bg-[#F2B84B] opacity-[0.12] blur-[120px]" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:pb-24 lg:pt-20">
          <div>
            <h1 className="text-[2.6rem] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-[4.25rem]">
              Refer 2 students.
              <br />
              <span className="relative inline-block text-[#F2B84B]">
                Tonight&apos;s biryani
                <svg aria-hidden="true" viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full">
                  <path d="M2 9 C 60 2, 120 13, 180 6 S 270 3, 298 8" fill="none" stroke="#F2B84B" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
                </svg>
              </span>
              <br />
              is sorted.
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-slate-300">
              Share your code with CBSE Class 10 and 12 students you know. Earn{" "}
              <b className="text-white">₹75–₹200 for every student</b> who joins Notenix, paid to your UPI the same day.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <a href="#apply" className="group inline-flex items-center gap-2 rounded-xl bg-[#F2B84B] px-6 py-3.5 font-semibold text-[#0B1F3A] shadow-[0_8px_30px_-8px_rgba(242,184,75,0.6)] transition-all hover:bg-[#FFD58A]">
                Get my code <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" />
              </a>
              <a href="#how" className="inline-flex items-center rounded-xl px-6 py-3.5 font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/10">
                How it works
              </a>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
              {["Free to join", "No targets", "Paid by 8 pm, same day"].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[#F2B84B]" /> {t}</li>
              ))}
            </ul>
            <BoardCountdown className="mt-8" />
            <p className="mt-6 text-sm text-slate-400">
              Already a partner?{" "}
              <a href="/earn/me" className="font-semibold text-white underline-offset-4 hover:underline">Open your dashboard</a>
            </p>
          </div>

          {/* What tonight looks like: two payouts landing, plus the next bonus */}
          <div className="relative mx-auto w-full max-w-sm lg:max-w-none">
            <div className="absolute -left-6 -top-8 z-10 hidden rotate-[-8deg] items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[#0B1F3A] shadow-xl sm:flex">
              <svg width="38" height="38" viewBox="0 0 250 250" aria-hidden="true">
                <path d="M40 112 C 60 70, 190 70, 210 112" fill="#FFD58A" stroke="#F2B84B" strokeWidth="8" />
                <path d="M28 112 H222 L206 176 C 200 204, 176 218, 150 218 H100 C 74 218, 50 204, 44 176 Z" fill="#F2B84B" />
                <path d="M28 112 H222" stroke="#E0A030" strokeWidth="10" strokeLinecap="round" />
              </svg>
              <span className="text-sm font-bold leading-tight">₹300 =<br />biryani night</span>
            </div>

            <div className="space-y-3">
              {[
                { time: "7:58 pm", who: "Aarav · Class 10 Maths + Science" },
                { time: "6:12 pm", who: "Diya · Class 10 Maths + Science" },
              ].map((p, i) => (
                <div key={p.time}
                  className={`flex items-center gap-4 rounded-2xl bg-white p-4 text-[#0B1F3A] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)] ${i === 1 ? "opacity-80 lg:ml-8" : ""}`}>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check size={20} strokeWidth={3} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold">₹150 received</span>
                      <span className="text-xs text-slate-500">{p.time}</span>
                    </div>
                    <div className="truncate text-sm text-slate-600">Notenix payout · code RAHUL47</div>
                    <div className="truncate text-xs text-slate-500">{p.who}</div>
                  </div>
                </div>
              ))}

              <div className="rounded-2xl bg-[#132C4F] p-5 ring-1 ring-white/10 lg:mr-8">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-white">Next double payout</span>
                  <span className="text-slate-300">3 of 5 students</span>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((n) => (
                    <span key={n} className={`h-2.5 rounded-full ${n < 3 ? "bg-[#F2B84B]" : n === 4 ? "bg-[#F2B84B]/30 ring-1 ring-[#F2B84B]" : "bg-white/15"}`} />
                  ))}
                </div>
                <p className="mt-3 text-sm text-slate-300">2 more and your 5th student pays you <b className="text-[#F2B84B]">double</b>.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative border-t border-white/10 bg-[#081830]">
          <dl className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-white/10 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6">
            {[
              { k: "Per student", v: "₹75–₹200" },
              { k: "Paid", v: "Same day, by 8 pm" },
              { k: "Every 5th student", v: "Pays double" },
            ].map((s) => (
              <div key={s.k} className="py-5 sm:px-6 sm:first:pl-0">
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{s.k}</dt>
                <dd className="mt-1 text-xl font-bold text-white">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-14 sm:px-6">
        <span className="eyebrow">How it works</span>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-6">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-600 text-white"><s.icon size={18} /></span>
              <div className="mt-4 text-xs font-bold text-ink-subtle">STEP {i + 1}</div>
              <div className="font-semibold text-ink">{s.title}</div>
              <p className="mt-1 text-sm text-ink-muted">{s.desc}</p>
            </li>
          ))}
        </ol>

        <div className="mt-16 grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="eyebrow">What you&apos;re sharing</span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">The Notenix CBSE Board Pass</h2>
            <p className="mt-2 text-ink-muted">
              Board exam practice for CBSE Class 10 and 12, from now until the board exams. Students buy it on Notenix;
              your code gets them money off and gets you paid.
            </p>
            <ul className="mt-5 space-y-3">
              {[
                ["Full board papers", "in the latest CBSE pattern, including case-based and competency questions"],
                ["Instant marks", "with a worked answer for every question"],
                ["Progress reports for parents", "so families can see what to work on next"],
                ["A full timed paper every week", "from January until the exam"],
              ].map(([b, rest]) => (
                <li key={b} className="flex gap-3 text-sm text-ink-muted">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                  <span><b className="text-ink">{b}</b> {rest}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-2 text-sm">
              {["Class 10 Maths or Science", "Class 10 Maths + Science", "Class 12 single subject", "Class 12 PCM / PCB"].map((p) => (
                <span key={p} className="rounded-full bg-slate-100 px-3 py-1.5 font-medium text-ink">{p}</span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0B1F3A] p-6 text-white sm:p-7">
            <h3 className="text-lg font-bold">Who to tell</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              {[
                "Younger siblings and cousins in Class 10 or 12",
                "Juniors from your old school",
                "Neighbours and family friends with a child in boards",
                "Students you teach or tutor",
                "Your school's alumni or parents' WhatsApp groups",
              ].map((w) => (
                <li key={w} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F2B84B]" />{w}</li>
              ))}
            </ul>
            <h3 className="mt-7 text-lg font-bold">What works</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              {[
                "Message people one by one. A personal note beats a forward.",
                "Talk to the parent: they're the one who pays.",
                "Say your code out loud on calls. It's easy to remember.",
                "Follow up once, near their school's pre-boards.",
              ].map((w) => (
                <li key={w} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F2B84B]" />{w}</li>
              ))}
            </ul>
          </div>
        </div>

        <div id="share" className="mt-16 scroll-mt-20">
          <span className="eyebrow">What to send</span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">Ready-made messages, just add your code</h2>
          <p className="mt-2 max-w-2xl text-ink-muted">
            Copy one, or send it straight on WhatsApp. Feel free to make it sound like you.
          </p>
          <div className="mt-6">
            <ShareKit />
          </div>
        </div>

        <div className="mt-16">
          <span className="eyebrow">Earnings calculator</span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">How much could you make?</h2>
          <div className="mt-6">
            <EarningsCalculator />
          </div>
        </div>

        <div className="mt-16 grid gap-10 lg:grid-cols-2">
          <div>
            <span className="eyebrow">What you earn</span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">For every student who joins with your code</h2>
            <div className="mt-5 overflow-hidden rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-ink-subtle">
                  <tr><th className="px-4 py-3 font-semibold">Student buys</th><th className="px-4 py-3 text-right font-semibold">You earn</th></tr>
                </thead>
                <tbody>
                  {PAYOUTS.map((p) => (
                    <tr key={p.pack} className="border-t border-line">
                      <td className="px-4 py-3 text-ink">{p.pack}</td>
                      <td className="px-4 py-3 text-right font-bold text-ink">{p.earn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-5 rounded-xl bg-[#F2B84B] p-5 text-[#0B1F3A]">
              <div className="text-lg font-bold">Every 5th student pays double</div>
              <p className="mt-1 text-sm font-medium">Refer 5, get paid for 6. Refer 10, get paid for 12. Refer 15, get paid for 18.</p>
            </div>
            <p className="mt-4 text-sm text-ink-muted">Students who use your code also get money off their pack.</p>
          </div>

          <div>
            <span className="eyebrow">Partner rules</span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">Simple and fair</h2>
            <ul className="mt-5 space-y-3">
              {RULES.map((r) => (
                <li key={r} className="flex gap-3 text-sm text-ink-muted">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <Leaderboard />
          <div className="card flex flex-col p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600"><Award size={18} /></span>
              <h3 className="font-bold text-ink">Become a Campus Ambassador</h3>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              When {CERTIFICATE_AT} students have joined with your code, you get a <b className="text-ink">Notenix Campus
              Ambassador certificate</b> to download from your dashboard. Add it to your CV or LinkedIn: it shows
              you can sell, build trust and get results.
            </p>
            <p className="mt-auto pt-6 text-xs text-ink-subtle">Your progress towards it shows in your dashboard.</p>
          </div>
        </div>

        <div className="mt-16">
          <span className="eyebrow">Questions</span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">Frequently asked</h2>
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
        </div>

        <div id="apply" className="mt-14 scroll-mt-24">
          <PartnerForm />
        </div>

        <p className="mt-8 text-sm text-ink-muted">
          Questions? Write to <a href="mailto:support@notenix.com" className="font-semibold text-brand-600 hover:underline">support@notenix.com</a>.
        </p>
      </section>
    </div>
  );
}
