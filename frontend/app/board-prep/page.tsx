"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, FileText, FileCheck2, PenLine, ExternalLink, Layers } from "lucide-react";
import { cbseAPI } from "@/lib/api";
import { PageContainer, PageHeader, Spinner, EmptyState } from "@/components/ui/Page";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { daysToBoards } from "@/lib/cbse";
import { formatDate, cn } from "@/lib/utils";

type Paper = { id: string; series: string; name: string; qp: string; ms: string };
type Course = {
  course: string; name: string; until: string | null; marked_total: number; marked_used: number; marked_left: number;
  papers: Paper[]; sent: { details: string | null; status: string; assignment_id: number | null; created_at: string | null }[];
};

// Board prep: the CBSE Board Pass home. Official papers per subject, and up to N per subject
// sent to a tutor for marking (each opens its upload page straight away).
export default function BoardPrepPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [days, setDays] = useState<number | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("notenix_token")) { router.replace("/login?returnTo=/board-prep"); return; }
    setDays(daysToBoards());
    cbseAPI.hub().then(({ data }) => setCourses(data.courses)).catch(() => setError("Couldn't load your Board prep."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mark = async (c: Course, p: Paper) => {
    if (!confirm(`Send "${p.name} (${p.series})" to a tutor for marking?\n\nThis uses 1 of your ${c.marked_left} marked papers for ${c.name}. ` +
      "Sit the paper first (3 hours, closed book), then upload photos of your answers on the next page.")) return;
    setBusy(p.id); setError("");
    try {
      const { data } = await cbseAPI.mark(c.course, p.id);
      router.push(`/tests/${data.assignment_id}`);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Couldn't send it. Please try again.");
      setBusy(null);
    }
  };

  if (!courses && !error) return <PageContainer><Spinner label="Loading Board prep" /></PageContainer>;

  if (courses && courses.length === 0) {
    return (
      <PageContainer>
        <EmptyState icon={GraduationCap} title="No Board Pass on this account"
          desc="Board prep is for CBSE Board Pass students. Get a pass for Class 10 or 12."
          action={<Button href="/boards">See the Board Pass</Button>} />
      </PageContainer>
    );
  }

  const c = courses?.[tab];
  return (
    <PageContainer>
      <PageHeader icon={GraduationCap} title="Board prep"
        subtitle={days ? `${days} days until CBSE boards start (16 February). Sit full papers and get them marked.` : "Sit full papers and get them marked."} />
      {error && <p className="mb-4 text-sm text-red-600" role="alert">{error}</p>}

      {courses && courses.length > 1 && (
        <div className="mb-6 flex flex-wrap gap-2" role="tablist">
          {courses.map((x, i) => (
            <button key={x.course} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
              className={cn("rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                tab === i ? "bg-brand-600 text-white" : "bg-white text-ink-muted ring-1 ring-line hover:bg-slate-50")}>
              {x.name.replace("CBSE ", "")}
            </button>
          ))}
        </div>
      )}

      {c && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink"><PenLine size={16} className="text-brand-600" /> Tutor-marked papers</div>
              <div className="mt-3 flex items-end gap-3">
                <span className="text-3xl font-bold text-ink">{c.marked_left}</span>
                <span className="pb-1 text-sm text-ink-muted">of {c.marked_total} left for {c.name.replace("CBSE ", "")}</span>
              </div>
              <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${c.marked_total}, minmax(0, 1fr))` }} aria-hidden="true">
                {Array.from({ length: c.marked_total }).map((_, i) => (
                  <span key={i} className={cn("h-2.5 rounded-full", i < c.marked_used ? "bg-brand-600" : "bg-slate-200")} />
                ))}
              </div>
              <p className="mt-3 text-sm text-ink-muted">Sit a paper at home under exam conditions, then send it for marking below. A tutor marks it against the official CBSE marking scheme.</p>
            </div>
            <div className="card p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink"><Layers size={16} className="text-brand-600" /> Coming soon</div>
              <p className="mt-3 text-sm text-ink-muted">Board-pattern mock papers and chapter-wise practice with instant marks are being added to your pass.</p>
              {c.until && <p className="mt-3 text-xs text-ink-subtle">Your pass runs until {formatDate(c.until)}.</p>}
            </div>
          </div>

          <h2 className="mt-8 text-lg font-bold text-ink">Official CBSE papers</h2>
          <div className="mt-3 space-y-3">
            {c.papers.map((p) => (
              <div key={p.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-ink-muted"><FileText size={18} /></span>
                  <div>
                    <div className="font-semibold text-ink">{p.name}</div>
                    <div className="text-sm text-ink-muted">CBSE {p.series}</div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <a href={p.qp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline">
                        Question paper <ExternalLink size={13} />
                      </a>
                      <a href={p.ms} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink-muted hover:text-ink hover:underline">
                        <FileCheck2 size={13} /> Marking scheme
                      </a>
                    </div>
                  </div>
                </div>
                <Button size="sm" loading={busy === p.id} disabled={c.marked_left <= 0 || !!busy} onClick={() => mark(c, p)}>
                  <PenLine size={14} /> {c.marked_left > 0 ? "Get it marked" : "All marked papers used"}
                </Button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-subtle">Papers and marking schemes are CBSE&apos;s official sample papers, from cbseacademic.nic.in. Try a paper before opening its marking scheme.</p>

          {c.sent.length > 0 && (
            <>
              <h2 className="mt-8 text-lg font-bold text-ink">Sent for marking</h2>
              <div className="card mt-3 divide-y divide-line">
                {c.sent.map((s, i) => (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">{(s.details || "").replace("Mark my past paper: ", "")}</div>
                      <div className="text-xs text-ink-subtle">{s.created_at ? formatDate(s.created_at) : ""}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone={s.status === "assigned" ? "brand" : "neutral"}>{s.status === "assigned" ? "Upload or check marks" : s.status}</Badge>
                      {s.assignment_id && <Button href={`/tests/${s.assignment_id}`} size="sm" variant="secondary">Open</Button>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </PageContainer>
  );
}
