import type { Metadata } from "next";
import {
  School, Layers, Send, BarChart3, Upload, Globe2, ShieldCheck, Building2, ArrowRight, CheckCircle2, Mail,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

// Notenix for Schools: the home page of schools.notenix.com (next.config.js sends that address's
// "/" here, and notenix.com/schools forwards there). Until SCHOOLS_ENABLED is on in the backend it
// says "coming soon", stays out of search results and doesn't offer the school sign-in.

const SCHOOLS_SITE = "https://schools.notenix.com";
const CONTACT = "support@notenix.com";
const BACKEND = process.env.BACKEND_URL || "https://notenix-eu.onrender.com";

async function schoolsLive(): Promise<boolean> {
  try {
    const r = await fetch(`${BACKEND}/school/public`, { next: { revalidate: 300 } });
    return r.ok && (await r.json()).enabled === true;
  } catch {
    return false;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const live = await schoolsLive();
  return {
    title: { absolute: "Notenix for Schools: classes, homework and results in one place" },
    description:
      "Notenix for Schools gives every teacher their classes, lets them set work to a whole class in one click, and shows " +
      "who is behind and which topics the class finds hardest. GCSE, IGCSE, A-Level, SAT, AP, HSC, NCEA, CBSE and more.",
    alternates: { canonical: SCHOOLS_SITE },
    robots: live ? undefined : { index: false, follow: false },
    openGraph: { url: SCHOOLS_SITE, siteName: "Notenix for Schools", title: "Notenix for Schools" },
  };
}

const FEATURES = [
  { icon: Layers, title: "Classes and year groups", desc: "Set up your school the way it runs: 10B Physics in Year 10, 9A Maths in Year 9, each with its own teachers." },
  { icon: Send, title: "Set work to the whole class", desc: "Pick a test or homework, choose a due date, and every student in the class has it at once." },
  { icon: BarChart3, title: "See who needs help", desc: "Each class shows who has handed in, each student's average, and the topics the class finds hardest." },
  { icon: Upload, title: "Bring everyone in from a spreadsheet", desc: "Upload your class lists as a CSV. Logins are made and everyone lands in the right class." },
  { icon: Globe2, title: "Built for your curriculum", desc: "Practice for GCSE, IGCSE, A-Level, SAT, AP, HSC, VCE, NCEA, CBSE, Ontario and more, marked instantly." },
  { icon: ShieldCheck, title: "Your school's own space", desc: "Logins on your school's own name. Teachers only see their classes; no school ever sees another's." },
];

const STEPS = [
  { n: 1, title: "Talk to us", desc: "Tell us your year groups, subjects and exam boards. We set up your school on Notenix." },
  { n: 2, title: "Import your classes", desc: "Upload a spreadsheet of students and teachers, or add them by hand." },
  { n: 3, title: "Teachers set work", desc: "Teachers set work to their classes and follow results as they come in." },
];

export default async function SchoolsPage() {
  const live = await schoolsLive();
  const mail = `mailto:${CONTACT}?subject=${encodeURIComponent(live ? "Notenix for Schools: demo" : "Notenix for Schools: keep me posted")}`;

  return (
    <div className="bg-white">
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
          <School size={14} /> Notenix for Schools {live ? "" : "· coming soon"}
        </div>
        <h1 className="mt-5 max-w-3xl text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Every class, its homework and its results, in one place.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-ink-muted">
          Teachers set work to a whole class in one click. Students practise with instant marking. Heads of year see how
          every class is doing, and which topics need another lesson.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button href={mail} size="lg"><Mail size={18} /> {live ? "Book a demo" : "Tell me when it opens"}</Button>
          {live && <Button href="/login" variant="secondary" size="lg">School sign in <ArrowRight size={18} /></Button>}
        </div>
        {!live && (
          <p className="mt-4 text-sm text-ink-subtle">We&apos;re opening to a first group of schools soon. Email us to be one of them.</p>
        )}
      </section>

      <section id="features" className="scroll-mt-20 border-y border-line bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-6">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600"><f.icon size={20} /></span>
              <h2 className="mt-4 font-semibold text-ink">{f.title}</h2>
              <p className="mt-1.5 text-sm text-ink-muted">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="cbse" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-16 sm:px-6">
        <div className="grid items-center gap-8 rounded-2xl bg-gradient-to-br from-brand-700 to-brand-500 p-8 text-white sm:p-10 lg:grid-cols-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-brand-100">India</div>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Made for CBSE schools too</h2>
            <p className="mt-3 text-brand-50">
              Your school is set up the CBSE way, by Class and Section. Teachers set practice to a whole section, and you
              see every Class&apos;s results side by side before the board exams.
            </p>
          </div>
          <ul className="grid gap-3 text-sm sm:grid-cols-2">
            {["Classes and Sections, e.g. Class 10, 10-A", "CBSE Maths, Science, Physics, Chemistry and Biology",
              "Set work to a whole Section at once", "Results by Class, Section and topic"].map((t) => (
              <li key={t} className="flex items-start gap-2 rounded-lg bg-white/10 p-3"><CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {t}</li>
            ))}
          </ul>
        </div>
      </section>

      <section id="how"className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-ink">How it works</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n}>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{s.n}</span>
              <h3 className="mt-3 font-semibold text-ink">{s.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="card flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-ink"><Building2 size={20} className="text-brand-600" /> Bring Notenix to your school</h2>
            <ul className="mt-3 space-y-1.5 text-sm text-ink-muted">
              {["Start with a few classes, then grow", "Set up for you, including your class lists", "Pricing that fits the size of your school"].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 size={15} className="text-emerald-600" /> {t}</li>
              ))}
            </ul>
          </div>
          <Button href={mail} size="lg"><Mail size={18} /> {live ? "Book a demo" : "Register interest"}</Button>
        </div>
      </section>
    </div>
  );
}
