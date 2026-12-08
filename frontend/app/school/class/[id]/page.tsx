"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Users, ClipboardList, CheckCircle2, TrendingDown, Send, UserPlus, X, Archive, ArchiveRestore } from "lucide-react";
import { useAuthGuard } from "@/lib/guard";
import { teacherAPI } from "@/lib/api";
import { orgAPI } from "@/lib/orgApi";
import { schoolAPI, schoolTerms, pct, errText, type ClassDetail, type Person } from "@/lib/schoolApi";
import { PageContainer, PageHeader, StatCard, Spinner, EmptyState } from "@/components/ui/Page";
import { Button } from "@/components/ui/Button";
import { relativeTime } from "@/lib/utils";

const field = "rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500";

type TeacherTest = { id: number; title: string; subject: string; topic: string; kind: string; num_questions: number };

export default function ClassPage() {
  const { id } = useParams<{ id: string }>();
  const { user, ready } = useAuthGuard("teacher");
  const T = schoolTerms(user?.org?.curriculum);
  const [k, setK] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    try {
      setK((await schoolAPI.detail(id)).data);
    } catch {
      setMissing(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { if (ready) load(); }, [ready, load]);

  if (!ready || loading) return <Spinner label="Loading class…" />;
  if (missing || !k) {
    return (
      <PageContainer>
        <EmptyState icon={Users} title={`${T.group} not found`} desc="It may have been removed, or you don't teach it." />
      </PageContainer>
    );
  }

  const completed = k.work.reduce((s, w) => s + w.completed, 0);
  const set = k.work.reduce((s, w) => s + w.assigned, 0);
  const scored = k.roster.filter((r) => r.avg_score != null);
  const avg = scored.length ? scored.reduce((s, r) => s + (r.avg_score || 0), 0) / scored.length : null;

  return (
    <PageContainer>
      <Link href="/school" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft size={14} /> All {T.groups.toLowerCase()}
      </Link>
      <PageHeader
        title={k.name}
        subtitle={[k.year_group, k.subject, k.teachers.map((t) => t.full_name).join(", ") || "No teacher yet"].filter(Boolean).join(" · ")}
        actions={k.is_admin && (
          <Button variant="secondary" size="sm" onClick={async () => { await schoolAPI.update(k.id, { is_archived: !k.is_archived }); load(); }}>
            {k.is_archived ? <><ArchiveRestore size={14} /> Restore</> : <><Archive size={14} /> Archive</>}
          </Button>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Students" value={k.students} icon={Users} />
        <StatCard label="Pieces of work set" value={k.work.length} icon={ClipboardList} />
        <StatCard label="Completed" value={set ? `${completed}/${set}` : "—"} icon={CheckCircle2}
          hint={set ? `${Math.round((100 * completed) / set)}% handed in` : undefined} />
        <StatCard label={`${T.group} average`} value={pct(avg)} icon={TrendingDown} />
      </div>

      {!k.is_archived && <AssignWork classId={k.id} isAdmin={k.is_admin} groupName={T.group.toLowerCase()} onDone={load} />}

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-subtle">Students</h2>
          {k.roster.length === 0 ? (
            <EmptyState icon={Users} title="No students yet" desc="Add students below." />
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                  <tr><th className="p-3">Student</th><th className="p-3">Done</th><th className="p-3">Average</th><th className="p-3">Last seen</th><th /></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {k.roster.map((r) => {
                    const behind = r.assigned > 0 && r.completed < r.assigned;
                    return (
                      <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                        <td className="p-3">
                          <div className="font-medium text-ink">{r.full_name}</div>
                          <div className="text-xs text-ink-subtle">{r.login}</div>
                        </td>
                        <td className={`p-3 ${behind ? "text-amber-700" : ""}`}>{r.completed}/{r.assigned}</td>
                        <td className={`p-3 ${r.avg_score != null && r.avg_score < 50 ? "font-medium text-red-600" : ""}`}>{pct(r.avg_score)}</td>
                        <td className="p-3 text-ink-subtle">{r.last_active ? relativeTime(r.last_active) : "never"}</td>
                        <td className="p-3 text-right">
                          <button title="Remove from class" className="text-ink-subtle hover:text-red-600"
                            onClick={async () => { if (confirm(`Remove ${r.full_name} from ${k.name}? Their work and marks are kept.`)) { await schoolAPI.members(k.id, { remove: [r.id] }); load(); } }}>
                            <X size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <AddStudents k={k} onDone={load} />
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-subtle">Weakest topics</h2>
            {k.weakest_topics.length === 0 ? (
              <p className="text-sm text-ink-muted">Shows once students have handed in marked work.</p>
            ) : (
              <div className="card divide-y divide-line">
                {k.weakest_topics.map((t) => (
                  <div key={t.topic} className="flex items-center justify-between p-3 text-sm">
                    <span className="text-ink">{t.topic}</span>
                    <span className={t.avg_score < 50 ? "font-semibold text-red-600" : "text-ink-muted"}>{pct(t.avg_score)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-subtle">Work set</h2>
            {k.work.length === 0 ? (
              <p className="text-sm text-ink-muted">Nothing set to this {T.group.toLowerCase()} yet.</p>
            ) : (
              <div className="card divide-y divide-line">
                {k.work.map((w) => (
                  <div key={w.test_id} className="p-3 text-sm">
                    <div className="font-medium text-ink">{w.title}</div>
                    <div className="mt-0.5 flex justify-between text-xs text-ink-subtle">
                      <span>{w.completed}/{w.assigned} done{w.due_at ? ` · due ${new Date(w.due_at).toLocaleDateString()}` : ""}</span>
                      <span>avg {pct(w.avg_score)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

function AssignWork({ classId, isAdmin, groupName, onDone }: { classId: number; isAdmin: boolean; groupName: string; onDone: () => void }) {
  const [tests, setTests] = useState<TeacherTest[]>([]);
  const [testId, setTestId] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // Teachers set their own tests; a school admin may set any test in the school.
    const load = isAdmin
      ? orgAPI.tests().then(({ data }) => data.map((t) => ({ id: t.id, title: t.title, subject: t.subject, topic: "", kind: t.kind,
          num_questions: t.num_questions })))
      : teacherAPI.listTests().then(({ data }) => (Array.isArray(data) ? data : []));
    load.then(setTests).catch(() => setTests([]));
  }, [isAdmin]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(""); setError("");
    try {
      const dueIso = due ? new Date(`${due}T23:59:00`).toISOString() : null;
      const { data } = await schoolAPI.assign(classId, Number(testId), dueIso);
      setMsg(`Set "${data.test}" to ${data.assigned} student${data.assigned === 1 ? "" : "s"}` +
        (data.already_had_it ? ` (${data.already_had_it} already had it)` : "") + ".");
      setTestId(""); setDue("");
      onDone();
    } catch (e2) {
      setError(errText(e2, "Couldn't set that work."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mt-6 flex flex-wrap items-end gap-3 p-4">
      <div className="min-w-[16rem] flex-1">
        <label className="text-xs font-medium text-ink-muted">Set work to the whole {groupName}</label>
        <select className={`${field} mt-1 w-full`} value={testId} onChange={(e) => setTestId(e.target.value)} required>
          <option value="">Choose one of your tests or homework…</option>
          {tests.map((t) => <option key={t.id} value={t.id}>{t.title} · {t.subject}{t.kind === "homework" ? " (homework)" : ""}</option>)}
        </select>
      </div>
      <div>
        <label className="text-xs font-medium text-ink-muted">Due (optional)</label>
        <input type="date" className={`${field} mt-1 block`} value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      <Button type="submit" loading={busy} disabled={!testId}><Send size={15} /> Set to {groupName}</Button>
      {tests.length === 0 && <p className="w-full text-xs text-ink-subtle">No tests yet. <Link className="text-brand-600" href="/teacher/tests/new">Create one</Link> first.</p>}
      {msg && <p className="w-full text-sm text-emerald-700">{msg}</p>}
      {error && <p className="w-full text-sm text-red-600">{error}</p>}
    </form>
  );
}

function AddStudents({ k, onDone }: { k: ClassDetail; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) schoolAPI.people().then(({ data }) => setPeople(data)).catch(() => setPeople([]));
  }, [open]);

  const inClass = useMemo(() => new Set(k.roster.map((r) => r.id)), [k.roster]);
  const choices = people.filter((p) => p.role === "student" && !inClass.has(p.id) &&
    (!q || p.full_name.toLowerCase().includes(q.toLowerCase())));

  if (!open) {
    return <Button variant="secondary" size="sm" className="mt-3" onClick={() => setOpen(true)}><UserPlus size={14} /> Add students</Button>;
  }

  const save = async () => {
    setBusy(true); setError("");
    try {
      await schoolAPI.members(k.id, { add: picked });
      setPicked([]); setOpen(false); onDone();
    } catch (e) {
      setError(errText(e, "Couldn't add them."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mt-3 p-4">
      <div className="flex items-center gap-2">
        <input className={`${field} flex-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students…" />
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
      <div className="mt-3 max-h-64 divide-y divide-line overflow-auto">
        {choices.length === 0 && <p className="p-2 text-sm text-ink-subtle">No other students to add.</p>}
        {choices.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-3 p-2 text-sm">
            <input type="checkbox" checked={picked.includes(p.id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} />
            <span className="text-ink">{p.full_name}</span>
            <span className="text-xs text-ink-subtle">{p.classes.join(", ") || "no class"}</span>
          </label>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <Button size="sm" className="mt-3" onClick={save} loading={busy} disabled={!picked.length}>
        Add {picked.length || ""} to {k.name}
      </Button>
    </div>
  );
}
