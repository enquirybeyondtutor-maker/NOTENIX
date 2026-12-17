import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, ClipboardCheck, Send, PenLine, UserCheck } from "lucide-react";
import { EXAMS, EXAM_BY_SLUG, requestHref, enrolHref } from "@/lib/exams";
import { SITE } from "@/lib/site";
import SampleQuiz from "@/components/SampleQuiz";
import { Button } from "@/components/ui/Button";
import FactValue from "@/components/FactValue";
import { hasEngine } from "@/lib/examApi";
import TmuaSeriesPrice from "@/components/TmuaSeriesPrice";
import { SERIES } from "@/lib/tmuaSeries";
import Maths2027Offer from "@/components/Maths2027Offer";
import { MATHS27_FOR_EXAM } from "@/lib/maths2027";

// Only the exams in lib/exams.ts exist; anything else 404s (static routes like /pricing win anyway).
export const dynamicParams = false;

export function generateStaticParams() {
  // SAT has its own page (app/sat) with the diagnostic and Notenix SAT.
  return EXAMS.filter((e) => e.slug !== "sat").map((e) => ({ exam: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ exam: string }> }): Promise<Metadata> {
  const exam = EXAM_BY_SLUG[(await params).exam];
  if (!exam) return {};
  const url = `${SITE}/${exam.slug}`;
  return {
    title: exam.title,
    description: exam.description,
    keywords: exam.keywords,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "Notenix", title: exam.title, description: exam.description },
    twitter: { card: "summary_large_image", title: exam.title, description: exam.description },
  };
}

const STEPS = [
  { icon: Send, title: "Request a test", desc: "Tell us your exam and when you want to sit it." },
  { icon: ClipboardCheck, title: "We send it", desc: "Our team assigns a full mock to your Notenix account." },
  { icon: PenLine, title: "Sit it online", desc: "Timed and exam-style, in your web browser." },
  { icon: UserCheck, title: "Tutor marks it", desc: "Get your score, written feedback and next steps." },
];

export default async function ExamPage({ params }: { params: Promise<{ exam: string }> }) {
  const exam = EXAM_BY_SLUG[(await params).exam];
  if (!exam) notFound();
  const url = `${SITE}/${exam.slug}`;
  const request = requestHref(exam.slug);
  const enrol = enrolHref(exam.slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Notenix", item: SITE },
          { "@type": "ListItem", position: 2, name: `${exam.name} practice`, item: url },
        ],
      },
      {
        "@type": "Course",
        name: `${exam.fullName} practice tests`,
        description: exam.description,
        url,
        provider: { "@type": "Organization", name: "Notenix", url: SITE },
        isAccessibleForFree: true,
        educationalLevel: exam.name,
        hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: "PT2H" },
        offers: { "@type": "Offer", price: "0", priceCurrency: "GBP", category: "Free" },
      },
      {
        "@type": "FAQPage",
        mainEntity: exam.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  const others = EXAMS.filter((e) => e.slug !== exam.slug);

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="dotted-grid absolute inset-0 opacity-70" />
        <div className="relative mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:py-20">
          <nav aria-label="Breadcrumb" className="text-xs text-ink-subtle">
            <Link href="/" className="hover:text-ink">Notenix</Link> <span className="mx-1">/</span> {exam.name} practice
          </nav>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
            {exam.name} practice tests, <span className="whitespace-nowrap text-brand-600 sm:block">marked by tutors</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-muted">{exam.tagline}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {hasEngine(exam.slug) ? (
              <Button href={`/${exam.slug}/diagnostic`} size="lg">Take the free {exam.name} diagnostic <ArrowRight size={18} /></Button>
            ) : (
              <Button href="#try" size="lg">Try free questions <ArrowRight size={18} /></Button>
            )}
            <Button href={request} variant="secondary" size="lg">
              Get a free marked mock
            </Button>
            <Button href={enrol} variant="secondary" size="lg">
              Enrol &amp; pay
            </Button>
          </div>
          <p className="mt-3 text-sm text-ink-muted">
            Ready to start? <Link href={enrol} className="font-medium text-brand-600 hover:underline">Create your account, enrol in {exam.name} and pay</Link>: you can start straight away.
          </p>
          <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {exam.facts.map((f) => (
              <div key={f.label} className="rounded-xl border border-line bg-white px-4 py-3">
                <dt className="text-xs font-medium text-ink-subtle">{f.label}</dt>
                <dd className="mt-1 text-sm font-semibold text-ink"><FactValue value={f.value} /></dd>
              </div>
            ))}
          </dl>
          {hasEngine(exam.slug) && (
            <p className="mt-5 text-sm text-ink-muted">
              Already on Notenix {exam.name}? <Link href={`/${exam.slug}/practice`} className="font-medium text-brand-600 hover:underline">Open your practice tests, skill map and study plan</Link>
            </p>
          )}
        </div>
      </section>

      {/* GCSE / IGCSE Maths: the 2027 course (topic tests + a mock every Sunday) */}
      {MATHS27_FOR_EXAM[exam.slug] && <Maths2027Offer slug={MATHS27_FOR_EXAM[exam.slug]} />}

      {/* TMUA only: point mock-seekers at the TMUA Mock Series */}
      {exam.slug === "tmua" && (
        <section id="tmua-mocks" className="scroll-mt-20 border-b border-line bg-brand-50/60">
          <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">
                Looking for TMUA mocks? · {SERIES.sitting} sitting
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">Join the Notenix TMUA Mock Series</h2>
              <p className="mt-2 leading-relaxed text-ink-muted">
                10 full computer-based mocks plus a Baseline Mock, on screen, timed and with no calculator, just like the real
                test. You get an instant score, a ranking and worked solutions for every mock. The first mock opens Wed 25 Nov;
                the last is Sat 2 Jan, just before the {SERIES.examWindow} test window.
              </p>
              <p className="mt-3 text-sm text-ink-muted"><TmuaSeriesPrice variant="line" /> · open to every TMUA candidate</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3 lg:flex-col">
              <Button href="/tmua-mocks" size="lg">See the mock series <ArrowRight size={18} /></Button>
              <Button href="/tmua-mocks#schedule" variant="secondary" size="lg">Mock schedule</Button>
            </div>
          </div>
        </section>
      )}

      {/* About + format */}
      <section className="mx-auto grid max-w-5xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-bold text-ink">{exam.fullName}: an overview</h2>
          <p className="mt-4 leading-relaxed text-ink-muted">{exam.intro}</p>
          <h3 className="mt-8 text-lg font-semibold text-ink">{exam.name} format</h3>
          <ul className="mt-3 space-y-2">
            {exam.format.map((x) => (
              <li key={x} className="flex gap-2 text-sm leading-relaxed text-ink-muted">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-600" /> {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-6 sm:p-8">
          <h2 className="text-xl font-bold text-ink">How Notenix helps you prepare</h2>
          <ul className="mt-5 space-y-3">
            {exam.howWeHelp.map((x) => (
              <li key={x} className="flex gap-2 text-sm leading-relaxed text-ink-muted">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> {x}
              </li>
            ))}
          </ul>
          <Button href={request} className="mt-6 w-full">Get your first test free</Button>
          <p className="mt-2 text-center text-xs text-ink-subtle">One free tutor-marked test per student. More tests with a Notenix subscription.</p>
          <Button href={enrol} variant="secondary" className="mt-4 w-full">Enrol &amp; pay for {exam.name}</Button>
        </div>
      </section>

      {/* Free sample */}
      <section id="try" className="scroll-mt-20 border-y border-line bg-white">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <span className="eyebrow">Free, no sign-up</span>
          <h2 className="mt-2 text-2xl font-bold text-ink">Free {exam.name} practice questions</h2>
          <p className="mt-2 text-ink-muted">Answer each question and check it instantly. Worked solutions included.</p>
          <div className="mt-8">
            <SampleQuiz examName={exam.name} questions={exam.samples} requestHref={request} />
          </div>
        </div>
      </section>

      {/* Request flow */}
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold text-ink">Get a full {exam.name} mock marked by our team</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title}>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-600 text-white"><s.icon size={18} /></span>
              <div className="mt-3 text-xs font-bold text-ink-subtle">0{i + 1}</div>
              <h3 className="mt-1 font-semibold text-ink">{s.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{s.desc}</p>
            </div>
          ))}
        </div>
        <Button href={request} className="mt-8">
          Request your {exam.name} mock <ArrowRight size={16} />
        </Button>
      </section>

      {/* FAQ */}
      <section className="border-t border-line bg-white">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold text-ink">{exam.name} practice: frequently asked questions</h2>
          <div className="mt-6 divide-y divide-line">
            {exam.faqs.map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="cursor-pointer list-none font-medium text-ink marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {f.q}
                    <span className="text-ink-subtle transition-transform group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{f.a}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 text-sm text-ink-muted">
            Also practise:{" "}
            {others.map((e, i) => (
              <span key={e.slug}>
                <Link href={`/${e.slug}`} className="font-medium text-brand-600 hover:underline">{e.name}</Link>
                {i < others.length - 1 ? " · " : ""}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
