"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, AlertCircle, CheckCircle2, ClipboardCheck, BookOpen, LineChart, Timer } from "lucide-react";
import { gcseAPI, saveAuth } from "@/lib/api";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

// Keys match backend/routers/gcse.py SUBJECTS.
// Only subjects with timed mocks (lib/examApi ENGINE_EXAMS) are offered.
const SUBJECTS = [
  { key: "maths", name: "Maths" }, { key: "biology", name: "Biology" },
  { key: "chemistry", name: "Chemistry" }, { key: "physics", name: "Physics" },
];
const MAX = 4;

const PERKS = [
  { icon: Timer, title: "Timed practice tests", desc: "Exam-style questions for your subjects, marked instantly." },
  { icon: ClipboardCheck, title: "Past-paper practice", desc: "Work through papers the way the real exam feels." },
  { icon: LineChart, title: "See your weak topics", desc: "Your marks show exactly what to fix before the exam." },
  { icon: BookOpen, title: "Help from a tutor", desc: "Book a free trial class with Beyond Tutors any time." },
];

/**
 * Free 7-day Notenix GCSE trial, signed up by the student.
 * Step 1: name, subjects + their own email (e.g. Gmail) → 6-digit code emailed.
 * Step 2: code verified → a @notenix.com user ID is issued.
 * Step 3: the student chooses a password → the trial week starts.
 */
export default function GcseTrialPage() {
  const router = useRouter();
  const [step, setStep] = useState<"details" | "code" | "password" | "done">("details");
  const [name, setName] = useState("");
  const [subjects, setSubjects] = useState<string[]>(["maths"]);
  const [email, setEmail] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loginId, setLoginId] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [courses, setCourses] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {  // ?subject=physics from a subject page
    const q = new URLSearchParams(window.location.search);
    const s = q.get("subject");
    if (s && SUBJECTS.some((x) => x.key === s)) setSubjects([s]);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const toggle = (k: string) =>
    setSubjects((cur) => cur.includes(k) ? cur.filter((x) => x !== k) : cur.length >= MAX ? cur : [...cur, k]);

  const first = name.trim().split(" ")[0] || "you";
  const fail = (err: any, msg: string) => setError(err.response?.data?.detail || msg);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setError("");
    try {
      await gcseAPI.startTrial({ full_name: name, email, level: "gcse", subjects, agree_terms: agreed,
                                 parent_email: parentEmail.trim() || undefined });
      setStep("code");
      setCooldown(60);
    } catch (err: any) {
      fail(err, "Couldn't send the code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await gcseAPI.verifyTrial({ email, code });
      setLoginId(data.login_id);
      setSetupToken(data.setup_token);
      setStep("password");
    } catch (err: any) {
      fail(err, "Couldn't check the code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const complete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords don't match.");
    setLoading(true);
    setError("");
    try {
      const { data } = await gcseAPI.completeTrial({ email, setup_token: setupToken, password });
      saveAuth(data.access_token, data.user);
      setCourses(data.courses || []);
      setStep("done");
    } catch (err: any) {
      fail(err, "Couldn't start the trial. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden bg-gradient-to-br from-brand-700 via-brand-600 to-indigo-500 p-12 lg:flex">
        <div className="flex w-full flex-col justify-between">
          <Logo href="/" light />
          <div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">Free for 7 days · no card</span>
            <h2 className="mt-4 text-3xl font-bold leading-tight text-white">Know where you stand before the exam does.</h2>
            <p className="mt-4 max-w-sm text-brand-100">
              Sit timed GCSE practice papers, see your marks straight away, and find the topics losing you the most marks.
            </p>
            <ul className="mt-8 space-y-4">
              {PERKS.map((p) => (
                <li key={p.title} className="flex gap-3 text-white">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/15"><p.icon size={16} /></span>
                  <span><b className="block text-sm">{p.title}</b><span className="text-sm text-brand-100">{p.desc}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-brand-200">© {new Date().getFullYear()} Notenix · GCSE with Beyond Tutors</p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo href="/" /></div>

          {step === "done" ? (
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 size={14} /> Trial started
              </span>
              <h1 className="mt-3 text-2xl font-bold text-ink">Your free week starts now, {first}</h1>
              {courses.length > 0 && <p className="mt-2 text-sm text-ink-muted">{courses.join(" · ")}</p>}
              <div className="mt-6 rounded-xl border border-line bg-brand-50 p-4">
                <div className="text-xs text-ink-muted">Your Notenix login</div>
                <div className="mt-1 font-mono text-base font-semibold text-ink">{loginId}</div>
                <div className="mt-1 text-xs text-ink-muted">Sign in with this user ID (not your email) and your password. We&apos;ve emailed it to you too.</div>
              </div>
              <Button size="lg" className="mt-6 w-full"
                onClick={() => router.push(subjects.length === 1 ? `/gcse-${subjects[0]}/practice` : "/courses")}>
                {subjects.length === 1 ? "Start practising" : "Open my courses"} <ArrowRight size={16} />
              </Button>
              <Button variant="secondary" className="mt-3 w-full" href="https://www.thebeyondtutors.com/book">
                Book a free trial class
              </Button>
            </div>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 lg:hidden">
                Free for 7 days · no card
              </span>
              <h1 className="mt-3 text-2xl font-bold text-ink">Start a free GCSE trial</h1>
              <p className="mt-1.5 text-sm text-ink-muted">Maths, Biology, Chemistry and Physics. Takes a minute; no payment details.</p>

              {error && (
                <div className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
                </div>
              )}
              {step === "code" && !error && (
                <div className="mt-5 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> We&apos;ve emailed a 6-digit code to {email}.
                </div>
              )}

              {step === "details" ? (
                <form onSubmit={sendCode} className="mt-6 space-y-4">
                  <Field label="Your name">
                    <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" autoComplete="name" />
                  </Field>
                  <Field label="GCSE subjects">
                    <div className="flex flex-wrap gap-2">
                      {SUBJECTS.map((s) => {
                        const on = subjects.includes(s.key);
                        return (
                          <button key={s.key} type="button" onClick={() => toggle(s.key)} aria-pressed={on}
                            disabled={!on && subjects.length >= MAX}
                            className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-40",
                              on ? "border-brand-600 bg-brand-600 text-white" : "border-line text-ink hover:border-brand-300")}>
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                  <Field label="Your email">
                    <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com" autoComplete="email" />
                  </Field>
                  <Field label="Parent's email (optional)">
                    <Input type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)}
                      placeholder="parent@example.com" />
                  </Field>
                  <label className="flex items-start gap-2.5 text-sm text-ink">
                    <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-600" />
                    <span>
                      I agree to the{" "}
                      <a href="/terms" target="_blank" className="font-semibold text-brand-600 hover:underline">Terms</a> and{" "}
                      <a href="/privacy" target="_blank" className="font-semibold text-brand-600 hover:underline">Privacy policy</a>.
                      The trial is free and ends by itself after 7 days.
                    </span>
                  </label>
                  <Button type="submit" loading={loading} disabled={!agreed || subjects.length === 0} size="lg" className="w-full">
                    {loading ? "Sending…" : <>Email me a code <ArrowRight size={16} /></>}
                  </Button>
                  <p className="text-center text-xs text-ink-subtle">
                    Already have an account? <a href="/login" className="font-medium text-brand-600 hover:underline">Sign in</a>
                  </p>
                </form>
              ) : step === "password" ? (
                <form onSubmit={complete} className="mt-6 space-y-4">
                  <div className="rounded-xl border border-line bg-brand-50 p-4">
                    <div className="text-xs text-ink-muted">Email confirmed. Your Notenix user ID is</div>
                    <div className="mt-1 font-mono text-base font-semibold text-ink">{loginId}</div>
                    <div className="mt-1 text-xs text-ink-muted">You&apos;ll sign in with this and the password you choose below.</div>
                  </div>
                  <Field label="Choose a password">
                    <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters" autoComplete="new-password" />
                  </Field>
                  <Field label="Type it again">
                    <Input type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Same password" autoComplete="new-password" />
                  </Field>
                  <Button type="submit" loading={loading} size="lg" className="w-full">
                    {loading ? "Starting…" : <>Start my free GCSE week <ArrowRight size={16} /></>}
                  </Button>
                </form>
              ) : (
                <form onSubmit={verify} className="mt-6 space-y-4">
                  <Field label="6-digit code">
                    <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••"
                      className="w-full rounded-lg border border-line bg-white px-3.5 py-3 text-center text-2xl font-semibold tracking-[0.5em] text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-600/10" />
                  </Field>
                  <Button type="submit" loading={loading} disabled={code.length !== 6} size="lg" className="w-full">
                    {loading ? "Checking…" : <>Confirm my email <ArrowRight size={16} /></>}
                  </Button>
                  <div className="flex items-center justify-between text-sm">
                    <button type="button" onClick={() => { setStep("details"); setError(""); }} className="text-ink-muted hover:text-ink">
                      Change details
                    </button>
                    <button type="button" onClick={() => sendCode()} disabled={cooldown > 0 || loading}
                      className="font-semibold text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-ink-subtle">
                      {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
