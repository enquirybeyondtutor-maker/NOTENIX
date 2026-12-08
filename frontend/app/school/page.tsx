"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { School, Users, GraduationCap, Layers, Plus, Upload, ArrowRight, Archive, Copy, Check } from "lucide-react";
import { useAuthGuard } from "@/lib/guard";
import { schoolAPI, schoolTerms, pct, errText, type ClassRow, type Person, type SchoolOverview, type ImportResult, type SchoolTerms } from "@/lib/schoolApi";
import { PageContainer, PageHeader, StatCard, Spinner, EmptyState } from "@/components/ui/Page";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

const field = "rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500";

export default function SchoolPage() {
  const { user, ready } = useAuthGuard("teacher");
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [school, setSchool] = useState("");
  const [overview, setOverview] = useState<SchoolOverview | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await schoolAPI.classes(showArchived);
      setClasses(data.classes); setIsAdmin(data.is_admin); setSchool(data.school);
      if (data.is_admin) setOverview((await schoolAPI.overview()).data);
    } catch (e: any) {
      if (e?.response?.status === 404) setMissing(true);
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => { if (ready) load(); }, [ready, load]);

  if (!ready || loading) return <Spinner label="Loading your school…" />;
  if (missing || !user?.org?.is_school) {
    return (
      <PageContainer>
        <EmptyState icon={School} title="Not available" desc="Classes are part of Notenix for Schools." />
      </PageContainer>
    );
  }

  const T = schoolTerms(user?.org?.curriculum);
  const byYear = classes.reduce<Record<string, ClassRow[]>>((acc, k) => {
    (acc[k.year_group || `No ${T.year.toLowerCase()}`] ||= []).push(k);
    return acc;
  }, {});

  return (
    <PageContainer>
      <PageHeader
        icon={School}
        title={isAdmin ? school : `My ${T.groups.toLowerCase()}`}
        subtitle={isAdmin ? `Your ${T.groups.toLowerCase()}, ${T.years.toLowerCase()} and how each is doing.` : `Open a ${T.group.toLowerCase()} to set work and see results.`}
      />

      {isAdmin && overview && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Students" value={overview.students} icon={GraduationCap}
              hint={overview.students_without_class ? `${overview.students_without_class} not in a ${T.group.toLowerCase()}` : undefined} />
            <StatCard label="Teachers" value={overview.teachers} icon={Users} />
            <StatCard label={T.groups} value={overview.classes} icon={Layers} />
            <StatCard label={T.years} value={overview.year_groups.length} icon={School} />
          </div>
          {overview.year_groups.length > 0 && (
            <div className="card mt-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                  <tr><th className="p-3">{T.year}</th><th className="p-3">{T.groups}</th><th className="p-3">Students</th>
                    <th className="p-3">Work set</th><th className="p-3">Completed</th><th className="p-3">Avg score</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {overview.year_groups.map((y) => (
                    <tr key={y.year_group}>
                      <td className="p-3 font-medium text-ink">{y.year_group === "No year group" ? `No ${T.year.toLowerCase()}` : y.year_group}</td>
                      <td className="p-3">{y.classes}</td>
                      <td className="p-3">{y.students}</td>
                      <td className="p-3">{y.work_set}</td>
                      <td className="p-3">{y.completed}{y.completion != null && <span className="text-ink-subtle"> ({y.completion}%)</span>}</td>
                      <td className="p-3">{pct(y.avg_score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-subtle">{T.groups}</h2>
        {isAdmin && (
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
          </label>
        )}
      </div>

      {classes.length === 0 ? (
        <div className="mt-3">
          <EmptyState icon={Layers} title={`No ${T.groups.toLowerCase()} yet`}
            desc={isAdmin ? `Add a ${T.group.toLowerCase()} below, or import your people from a spreadsheet.` : `Ask your school's admin to add you to a ${T.group.toLowerCase()}.`} />
        </div>
      ) : (
        Object.entries(byYear).map(([year, list]) => (
          <div key={year} className="mt-4">
            <div className="mb-2 text-sm font-medium text-ink">{year}</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((k) => (
                <Link key={k.id} href={`/school/class/${k.id}`} className="card flex items-center justify-between gap-3 p-4 hover:border-brand-300">
                  <div>
                    <div className="flex items-center gap-2 font-medium text-ink">
                      {k.name} {k.is_archived && <Badge tone="neutral"><Archive size={11} /> Archived</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-subtle">
                      {k.students} student{k.students === 1 ? "" : "s"}
                      {k.subject ? ` · ${k.subject}` : ""}
                      {k.teachers.length ? ` · ${k.teachers.map((t) => t.full_name).join(", ")}` : " · no teacher yet"}
                    </div>
                  </div>
                  <ArrowRight size={16} className="text-ink-subtle" />
                </Link>
              ))}
            </div>
          </div>
        ))
      )}

      {isAdmin && (
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <NewClass T={T} onCreated={load} />
          <ImportPeople T={T} onDone={load} />
        </div>
      )}
    </PageContainer>
  );
}

function NewClass({ T, onCreated }: { T: SchoolTerms; onCreated: () => void }) {
  const [f, setF] = useState({ name: "", year_group: "", subject: "" });
  const [teachers, setTeachers] = useState<Person[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    schoolAPI.people().then(({ data }) => setTeachers(data.filter((p) => p.role !== "student"))).catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await schoolAPI.create({ name: f.name, year_group: f.year_group || undefined, subject: f.subject || undefined, teacher_ids: picked });
      setF({ name: "", year_group: "", subject: "" }); setPicked([]);
      onCreated();
    } catch (e2) {
      setError(errText(e2, `Couldn't add the ${T.group.toLowerCase()}.`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Plus size={18} /> Add a {T.group.toLowerCase()}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <input className={field} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={`${T.group}, e.g. ${T.groupExample}`} required />
        <input className={field} value={f.year_group} onChange={(e) => setF({ ...f, year_group: e.target.value })} placeholder={`${T.year}, e.g. ${T.yearExample}`} />
        <input className={field} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Subject" />
      </div>
      {teachers.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-medium text-ink">Teachers</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {teachers.map((t) => {
              const on = picked.includes(t.id);
              return (
                <button type="button" key={t.id} onClick={() => setPicked(on ? picked.filter((x) => x !== t.id) : [...picked, t.id])}
                  className={`rounded-full border px-3 py-1 text-xs ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-ink-muted"}`}>
                  {t.full_name}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <Button type="submit" className="mt-4" loading={busy}>Add {T.group.toLowerCase()}</Button>
    </form>
  );
}

function ImportPeople({ T, onDone }: { T: SchoolTerms; onDone: () => void }) {
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [copied, setCopied] = useState(false);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => setCsv(String(r.result || ""));
    r.readAsText(file);
  };

  const submit = async () => {
    setBusy(true); setError(""); setResult(null);
    try {
      const { data } = await schoolAPI.import(csv);
      setResult(data);
      if (data.created.length) { setCsv(""); onDone(); }
    } catch (e) {
      setError(errText(e, "Couldn't import those people."));
    } finally {
      setBusy(false);
    }
  };

  const logins = result?.created.map((p) => `${p.full_name},${p.role},${p.class || ""},${p.login},${p.password}`).join("\n") || "";

  return (
    <div className="card p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Upload size={18} /> Import people from a spreadsheet</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Save your sheet as CSV. Only <code>full_name</code> is needed. <code>year_group</code> is the {T.year.toLowerCase()} and <code>class</code> the {T.group.toLowerCase()}; one that doesn&apos;t exist yet is made for you.
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-ink-muted">{T.sample}</pre>
      <input type="file" accept=".csv,text/csv" className="mt-3 block text-sm" onChange={(e) => readFile(e.target.files?.[0])} />
      <textarea className={`${field} mt-3 h-32 w-full font-mono text-xs`} value={csv} onChange={(e) => setCsv(e.target.value)}
        placeholder="…or paste the CSV here" />
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <Button className="mt-3" onClick={submit} loading={busy} disabled={!csv.trim()}>Import</Button>

      {result && (
        <div className="mt-4 space-y-3 text-sm">
          <p className="text-ink">
            Added {result.created.length} {result.created.length === 1 ? "person" : "people"}
            {result.new_classes.length ? `, and new ${T.groups.toLowerCase()}: ${result.new_classes.join(", ")}` : ""}.
          </p>
          {result.created.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-amber-800">Passwords are shown only once. Copy them now.</span>
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(`name,role,class,login,password\n${logins}`); setCopied(true); }}>
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy all"}
                </Button>
              </div>
              <pre className="mt-2 max-h-48 overflow-auto text-xs text-amber-900">{logins}</pre>
            </div>
          )}
          {result.errors.length > 0 && (
            <ul className="list-disc pl-5 text-red-600">
              {result.errors.map((e) => <li key={e.row}>Row {e.row} ({e.full_name || "no name"}): {e.error}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
