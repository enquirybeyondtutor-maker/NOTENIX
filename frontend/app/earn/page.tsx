import type { Metadata } from "next";
import { UserPlus, Share2, Wallet, CheckCircle2, Award, ChevronDown, MessageCircle, ArrowRight, Check } from "lucide-react";
import { SITE } from "@/lib/site";
import PartnerForm from "@/components/PartnerForm";
import { BoardCountdown, EarningsCalculator, Leaderboard } from "@/components/earn/EarnWidgets";
import { CERTIFICATE_AT } from "@/lib/cbse";

const FAQ: [string, string][] = [
  ["Do I need to be in college?", "No. Most partners are college students, but anyone 18 or older with a UPI ID can join."],
  ["Is there a joining fee or a target?", "No fee and no target. Refer one student or fifty. You earn for every student who pays."],
  ["When exactly do I get paid?", "Once a student's payment reaches us and is confirmed, your earning is added to that evening's payout. We send payouts by UPI by 8 pm and email you when it's sent."],
  ["What if a parent forgets to enter my code?", "Send them the link from the messages in your dashboard: it fills in your code for them. If they still forget, ask them to WhatsApp us with your code before they pay."],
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
        {/* faint dot grid + a warm glow behind the bill */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-16 h-[520px] w-[520px] rounded-full bg-[#F2B84B] opacity-[0.14] blur-[120px]" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.25fr_0.75fr] lg:gap-10 lg:pb-20 lg:pt-20">
          <div>
            <h1 className="text-[2.3rem] font-extrabold leading-[1.04] tracking-[-0.025em] min-[400px]:text-[2.6rem] sm:text-6xl xl:text-[4.25rem]">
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
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              {/* A tear-off coupon: label on the left, a sample code stub past the perforation. */}
              <a href="#apply"
                className="group relative flex items-stretch rounded-xl bg-[#F2B84B] text-[#0B1F3A] shadow-[0_10px_34px_-10px_rgba(242,184,75,0.75)] transition-all hover:-translate-y-0.5 hover:bg-[#FFD58A] sm:inline-flex">
                <span className="flex flex-1 flex-col justify-center py-3 pl-6 pr-5 text-left">
                  <span className="text-lg font-extrabold leading-tight">Get my code</span>
                  <span className="text-xs font-semibold text-[#0B1F3A]/70">Free · takes 2 minutes</span>
                </span>
                <span aria-hidden="true" className="my-2 flex items-center gap-2 border-l-2 border-dashed border-[#0B1F3A]/35 px-5 font-mono text-sm font-bold tracking-wider">
                  YOURNAME47
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </span>
              </a>
              <a href="#how" className="inline-flex items-center justify-center rounded-xl px-7 py-4 font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/10">
                How it works
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
              {["Free to join", "No targets", "Paid by 8 pm, same day"].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[#F2B84B]" /> {t}</li>
              ))}
            </ul>
            <BoardCountdown className="mt-8" />
            <p className="mt-6 text-sm text-slate-400">
              Already a partner? <a href="/earn/me" className="font-semibold text-white hover:underline">Open your dashboard</a>
            </p>
          </div>

          {/* The pitch as a bill: two referrals paid for tonight's biryani. */}
          <div className="relative mx-auto w-full max-w-[350px] pt-6 lg:mr-0">
            <div className="absolute -left-3 top-0 z-10 flex -rotate-3 items-center gap-2.5 rounded-xl bg-white py-2 pl-2 pr-3.5 text-[#0B1F3A] shadow-xl sm:-left-10">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check size={16} strokeWidth={3} /></span>
              <span className="leading-tight">
                <span className="block text-sm font-bold">₹150 received</span>
                <span className="block text-[11px] text-slate-500">UPI · Notenix payout · 7:58 pm</span>
              </span>
            </div>
            <div className="relative rotate-[1.5deg] bg-[#FFFDF7] px-6 pb-8 pt-9 font-mono text-[13px] leading-relaxed text-[#1d1d1b] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]
              [mask-image:linear-gradient(#000,#000),radial-gradient(circle_at_8px_100%,transparent_7px,#000_7.5px)]
              [mask-position:0_0,0_100%] [mask-repeat:no-repeat,repeat-x] [mask-size:100%_calc(100%-8px),16px_8px]">
              <div className="text-center">
                <div className="text-base font-bold tracking-wide">CAMPUS BIRYANI CO.</div>
                <div className="text-[11px] text-[#6b6b66]">Order #4471 · Tonight, 8:42 pm</div>
              </div>
              <div className="my-4 border-t border-dashed border-[#bdbab0]" />
              <div className="flex justify-between"><span>Chicken biryani ×2</span><span>₹300</span></div>
              <div className="flex justify-between text-[#6b6b66]"><span>Extra raita</span><span>free</span></div>
              <div className="my-4 border-t border-dashed border-[#bdbab0]" />
              <div className="text-[11px] font-bold tracking-wide text-[#6b6b66]">PAID WITH</div>
              <div className="mt-1 flex justify-between"><span>Aarav, Class 10</span><span>₹150</span></div>
              <div className="flex justify-between"><span>Diya, Class 10</span><span>₹150</span></div>
              <div className="text-[11px] text-[#6b6b66]">Notenix payout · code RAHUL47</div>
              <div className="my-4 border-t border-dashed border-[#bdbab0]" />
              <div className="flex items-end justify-between">
                <span className="text-base font-bold">TOTAL</span>
                <span className="text-2xl font-bold">₹300</span>
              </div>
              <div className="absolute bottom-[4.6rem] left-[38%] -rotate-12 rounded-md border-[3px] border-[#1a8f4a] px-2.5 py-0.5 font-sans text-xl font-black tracking-widest text-[#1a8f4a] opacity-80">
                PAID
              </div>
              <div className="mt-8 text-center text-[11px] text-[#6b6b66]">Thank you. Refer again soon!</div>
            </div>
          </div>
        </div>

        <div className="relative border-t border-white/10 bg-[#081830]">
          <dl className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-white/10 px-5 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6">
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

        <div className="mt-16 flex flex-col gap-6 rounded-2xl bg-[#E7F7EE] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#1FA855] text-white"><MessageCircle size={20} /></span>
            <div>
              <h2 className="text-xl font-bold text-ink">We give you everything to send</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-700">
                Once you&apos;re approved, your partner dashboard has ready-made WhatsApp messages for students and parents
                (English and Hinglish), a status poster with your code on it, and a link that applies your code for them.
                One tap to send.
              </p>
            </div>
          </div>
          <a href="#apply" className="shrink-0 rounded-xl bg-[#0B1F3A] px-5 py-3 text-center font-semibold text-white transition-colors hover:bg-[#132C4F]">Get my code</a>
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
