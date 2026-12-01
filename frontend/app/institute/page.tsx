"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Users, GraduationCap, ClipboardList, CheckSquare, UserPlus, Upload, KeyRound, Copy, Palette, Ban, CheckCircle2, BookOpen, ArrowLeft } from "lucide-react";
import { getUser } from "@/lib/api";
import { orgAPI, type OrgUser, type OrgSettings, type OrgOverview, type OrgTest, type OrgRole } from "@/lib/orgApi";
import { PageContainer, PageHeader, StatCard, Spinner, EmptyState } from "@/components/ui/Page";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatDate, relativeTime, cn } from "@/lib/utils";

const field = "rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500";
const err = (e: any, fallback: string) => e?.response?.data?.detail || fallback;

type Issued = { full_name: string; login: string; password: string; role: string };

export default function InstitutePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Console />
    </Suspense>
  );
}

function Console() {
  const router = useRouter();
  const params = useSearchParams();
  // The super-admin opens any institute with ?org_id=; an institute's own admin needs nothing.
  const orgId = params.get("org_id") ? Number(params.get("org_id")) : null;
  const [settings, setSettings] = useState<(OrgSettings & { students_used: number }) | null>(null);
  const [overview, setOverview] = useState<OrgOverview | null>(null);
  const [users, setUsers] = useState<OrgUser[]>([]);
  const [tests, setTests] = useState<OrgTest[]>([]);
  const [issued, setIssued] = useState<Issued[]>([]);
  const [problem, setProblem] = useState("");
  const [tab, setTab] = useState<"people" | "tests" | "branding">("people");

  const load = () => {
    Promise.all([orgAPI.me(orgId), orgAPI.overview(orgId), orgAPI.users(orgId), orgAPI.tests(orgId)])
      .then(([s, o, u, t]) => { setSettings(s.data); setOverview(o.data); setUsers(u.data); setTests(t.data); })
      .catch((e) => setProblem(err(e, "Couldn't load your institute.")));
  };

  useEffect(() => {
    const u = getUser();
    if (!u) { router.replace("/login?returnTo=/institute"); return; }
    if (!u.is_org_admin && !u.is_admin) { router.replace("/dashboard"); return; }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  if (problem) return <PageContainer><EmptyState icon={Building2} title="Institute console" desc={problem} /></PageContainer>;
  if (!settings || !overview) return <Spinner label="Loading your institute…" />;

  const addIssued = (rows: Issued[]) => setIssued((prev) => [...rows, ...prev]);
  const seats = settings.max_students ? `${overview.students} of ${settings.max_students} seats` : `${overview.students} students`;

  return (
    <PageContainer>
      {orgId && (
        <Button href="/admin/institutes" variant="ghost" size="sm" className="mb-3"><ArrowLeft size={14} /> All institutes</Button>
      )}
      <PageHeader
        icon={Building2}
        title={settings.name}
        subtitle={`Your Notenix console. Logins look like name@${settings.login_domain}. ${settings.plan ? `Plan: ${settings.plan}.` : ""}`}
      />
      {!settings.is_active && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          This institute is paused: its people can't sign in until Notenix switches it back on.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Students" value={overview.students} hint={seats} icon={GraduationCap} />
        <StatCard label="Tutors" value={overview.teachers + overview.admins} hint={`${overview.admins} admin${overview.admins === 1 ? "" : "s"}`} icon={Users} />
        <StatCard label="Tests done (30 days)" value={overview.tests_completed_30_days} hint={`${overview.tests} tests made`} icon={ClipboardList} />
        <StatCard label="Waiting to be marked" value={overview.awaiting_marking} hint={`${overview.students_active_this_week} students active this week`} icon={CheckSquare} />
      </div>

      <IssuedBox issued={issued} onClear={() => setIssued([])} />

      <div className="mt-8 flex gap-1 border-b border-line">
        {([["people", "People"], ["tests", "Tests & homework"], ["branding", "Branding & library"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={cn("-mb-px border-b-2 px-4 py-2 text-sm font-medium",
              tab === k ? "border-brand-600 text-brand-700" : "border-transparent text-ink-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      {tab === "people" && (
        <>
          <AddPerson orgId={orgId} domain={settings.login_domain} onAdded={(i) => { addIssued([i]); load(); }} />
          <BulkAdd orgId={orgId} onDone={(rows) => { addIssued(rows); load(); }} />
          <People orgId={orgId} users={users} selfId={getUser()?.id} onIssued={(i) => addIssued([i])} onChanged={load} />
        </>
      )}
      {tab === "tests" && <Tests tests={tests} />}
      {tab === "branding" && <Branding orgId={orgId} settings={settings} onSaved={(s) => setSettings(s)} />}
    </PageContainer>
  );
}

/** Passwords are shown once, right after an account is made or reset. */
function IssuedBox({ issued, onClear }: { issued: Issued[]; onClear: () => void }) {
  if (!issued.length) return null;
  const text = issued.map((i) => `${i.full_name}\t${i.login}\t${i.password}`).join("\n");
  return (
    <div className="card mt-6 border-amber-200 bg-amber-50/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><KeyRound size={16} /> New sign-in details</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(text)}><Copy size={14} /> Copy all</Button>
          <Button size="sm" variant="ghost" onClick={onClear}>Done</Button>
        </div>
      </div>
      <p className="mt-1 text-sm text-ink-muted">Copy these now and send them to each person. Notenix doesn't keep the passwords, so they won't be shown again.</p>
      <table className="mt-3 w-full text-sm">
        <tbody>
          {issued.map((i) => (
            <tr key={i.login + i.password} className="border-t border-amber-200/70">
              <td className="py-1.5 pr-3 font-medium text-ink">{i.full_name}</td>
              <td className="py-1.5 pr-3 text-ink-muted">{i.role}</td>
              <td className="py-1.5 pr-3 font-mono">{i.login}</td>
              <td className="py-1.5 font-mono">{i.password}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AddPerson({ orgId, domain, onAdded }: { orgId: number | null; domain: string; onAdded: (i: Issued) => void }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<OrgRole>("student");
  const [login, setLogin] = useState("");
  const [parent, setParent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const { data } = await orgAPI.addUser({ full_name: name, role, login: login || undefined,
        parent_email: role === "student" ? parent || undefined : undefined }, orgId);
      onAdded({ full_name: data.user.full_name, login: data.user.login, password: data.password, role: data.user.role });
      setName(""); setLogin(""); setParent("");
    } catch (e2) {
      setError(err(e2, "Couldn't add this person."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mt-6 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><UserPlus size={18} /> Add a person</h2>
      <p className="mt-1 text-sm text-ink-muted">Students sit tests and get homework. Tutors set and mark work. Admins also run this console.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" required />
        <select className={field} value={role} onChange={(e) => setRole(e.target.value as OrgRole)}>
          <option value="student">Student</option>
          <option value="teacher">Tutor</option>
          <option value="admin">Admin</option>
        </select>
        <input className={field} value={login} onChange={(e) => setLogin(e.target.value)}
          placeholder="User ID (optional, e.g. amina)" title={`Becomes ${login || "name"}@${domain}`} />
        <input className={field} type="email" value={parent} onChange={(e) => setParent(e.target.value)}
          placeholder="Parent's email (optional)" disabled={role !== "student"} />
      </div>
      <p className="mt-2 text-xs text-ink-subtle">
        Their user ID will be <span className="font-mono">{(login || "firstname").toLowerCase()}@{domain}</span>. Leave it blank and Notenix picks one from the name.
      </p>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <Button type="submit" className="mt-4" loading={busy}>Add {role === "teacher" ? "tutor" : role}</Button>
    </form>
  );
}

function BulkAdd({ orgId, onDone }: { orgId: number | null; onDone: (rows: Issued[]) => void }) {
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ row: number; full_name: string; error: string }[]>([]);
  const [message, setMessage] = useState("");

  const readFile = (f: File | undefined) => f && f.text().then(setCsv);
  const submit = async () => {
    setBusy(true); setMessage(""); setErrors([]);
    try {
      const { data } = await orgAPI.bulk(csv, orgId);
      onDone(data.created.map((u) => ({ full_name: u.full_name, login: u.login, password: u.password, role: u.role })));
      setErrors(data.errors);
      setMessage(`${data.created.length} added${data.errors.length ? `, ${data.errors.length} skipped` : ""}.`);
      if (!data.errors.length) setCsv("");
    } catch (e) {
      setMessage(err(e, "Couldn't read that list."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mt-4 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Upload size={18} /> Add many at once</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Upload a CSV (or paste it) with the headings <code className="rounded bg-slate-100 px-1">full_name,role,parent_email</code>.
        Role is student, teacher or admin; blank means student. Up to 500 people at a time.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} className="text-sm" />
      </div>
      <textarea className={cn(field, "mt-3 h-28 w-full font-mono text-xs")} value={csv} onChange={(e) => setCsv(e.target.value)}
        placeholder={"full_name,role,parent_email\nAmina Bello,student,amina.mum@example.com\nJohn Okafor,teacher,"} />
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={submit} loading={busy} disabled={!csv.trim()}>Add everyone</Button>
        {message && <span className="text-sm text-ink-muted">{message}</span>}
      </div>
      {errors.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-red-600">
          {errors.map((e) => <li key={e.row}>Row {e.row}{e.full_name ? ` (${e.full_name})` : ""}: {e.error}</li>)}
        </ul>
      )}
    </div>
  );
}

function People({ orgId, users, selfId, onIssued, onChanged }: {
  orgId: number | null; users: OrgUser[]; selfId?: number; onIssued: (i: Issued) => void; onChanged: () => void;
}) {
  const [filter, setFilter] = useState<"all" | OrgRole>("all");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const shown = users.filter((u) => (filter === "all" || u.role === filter) &&
    (!q || (u.full_name + " " + u.login).toLowerCase().includes(q.toLowerCase())));

  const act = async (fn: () => Promise<unknown>) => {
    setError("");
    try { await fn(); onChanged(); } catch (e) { setError(err(e, "That didn't work.")); }
  };

  return (
    <div className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <h2 className="font-semibold text-ink">People ({users.length})</h2>
        <div className="flex gap-2">
          <input className={field} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={field} value={filter} onChange={(e) => setFilter(e.target.value as any)}>
            <option value="all">Everyone</option><option value="student">Students</option>
            <option value="teacher">Tutors</option><option value="admin">Admins</option>
          </select>
        </div>
      </div>
      {error && <p className="px-4 pt-3 text-sm text-red-600">{error}</p>}
      {shown.length === 0 ? (
        <p className="p-6 text-sm text-ink-muted">No one here yet. Add your tutors and students above.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-ink-subtle">
              <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">User ID</th><th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Parent</th><th className="px-4 py-2">Last active</th><th className="px-4 py-2 text-right">Actions</th></tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id} className={cn("border-t border-line", !u.is_active && "opacity-60")}>
                  <td className="px-4 py-2.5 font-medium text-ink">
                    {u.full_name} {!u.is_active && <Badge tone="danger" className="ml-1">Suspended</Badge>}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">{u.login}</td>
                  <td className="px-4 py-2.5">
                    <select className="rounded border border-line bg-white px-2 py-1 text-xs" value={u.role} disabled={u.id === selfId}
                      onChange={(e) => act(() => orgAPI.setRole(u.id, e.target.value as OrgRole, orgId))}>
                      <option value="student">Student</option><option value="teacher">Tutor</option><option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-ink-muted">{u.parent_email || "—"}</td>
                  <td className="px-4 py-2.5 text-xs text-ink-muted">{u.last_active ? relativeTime(u.last_active) : "Never"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" title="New password" onClick={() => act(async () => {
                        const { data } = await orgAPI.resetPassword(u.id, orgId);
                        onIssued({ full_name: u.full_name, login: u.login, password: data.password, role: u.role });
                      })}><KeyRound size={14} /> Password</Button>
                      {u.id !== selfId && (u.is_active ? (
                        <Button size="sm" variant="ghost" onClick={() => act(() => orgAPI.setActive(u.id, false, orgId))}><Ban size={14} /> Suspend</Button>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => act(() => orgAPI.setActive(u.id, true, orgId))}><CheckCircle2 size={14} /> Restore</Button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Tests({ tests }: { tests: OrgTest[] }) {
  if (!tests.length) {
    return <div className="mt-6"><EmptyState icon={ClipboardList} title="No tests yet"
      desc="Tests and homework your tutors make appear here. Only your institute can see them." /></div>;
  }
  return (
    <div className="card mt-6 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-ink-subtle">
          <tr><th className="px-4 py-2">Title</th><th className="px-4 py-2">Subject</th><th className="px-4 py-2">Made by</th>
            <th className="px-4 py-2">Type</th><th className="px-4 py-2 text-right">Assigned</th><th className="px-4 py-2 text-right">Done</th><th className="px-4 py-2">Created</th></tr>
        </thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.id} className="border-t border-line">
              <td className="px-4 py-2.5 font-medium text-ink">{t.title}</td>
              <td className="px-4 py-2.5 text-ink-muted">{t.subject} · {t.level}</td>
              <td className="px-4 py-2.5 text-ink-muted">{t.owner}</td>
              <td className="px-4 py-2.5"><Badge tone={t.kind === "homework" ? "warning" : "brand"}>{t.kind === "homework" ? "Homework" : "Test"}</Badge></td>
              <td className="px-4 py-2.5 text-right">{t.assigned}</td>
              <td className="px-4 py-2.5 text-right">{t.completed}</td>
              <td className="px-4 py-2.5 text-xs text-ink-muted">{t.created_at ? formatDate(t.created_at) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Branding({ orgId, settings, onSaved }: {
  orgId: number | null; settings: OrgSettings & { students_used: number }; onSaved: (s: OrgSettings & { students_used: number }) => void;
}) {
  const [name, setName] = useState(settings.name);
  const [color, setColor] = useState(settings.brand_color || "#5444DC");
  const [support, setSupport] = useState(settings.support_email || "");
  const [logo, setLogo] = useState<string | null>(null);   // new upload (data URI), if any
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 280_000) { setMsg("Please use a logo under 250 KB."); return; }
    const r = new FileReader();
    r.onload = () => setLogo(String(r.result));
    r.readAsDataURL(f);
  };
  const save = async (removeLogo = false) => {
    setBusy(true); setMsg("");
    try {
      const { data } = await orgAPI.update({ name, brand_color: color, support_email: support,
        ...(removeLogo ? { logo: "" } : logo ? { logo } : {}) }, orgId);
      onSaved(data); setLogo(null); setMsg("Saved. Your people see the new look next time a page loads.");
    } catch (e) {
      setMsg(err(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };
  const preview = logo || settings.logo_url;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <div className="card p-6">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><Palette size={18} /> Your branding</h2>
        <p className="mt-1 text-sm text-ink-muted">Shown at the top of Notenix for your people, and on every email to your students and parents.</p>
        <label className="mt-4 block text-sm font-medium text-ink">Institute name</label>
        <input className={cn(field, "mt-1 w-full")} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="mt-4 block text-sm font-medium text-ink">Logo (PNG, JPEG or WebP)</label>
        <div className="mt-1 flex items-center gap-4">
          <div className="grid h-14 w-40 place-items-center rounded-lg border border-line bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview ? <img src={preview} alt="Logo" className="max-h-12 max-w-[150px] object-contain" /> : <span className="text-xs text-ink-subtle">No logo</span>}
          </div>
          <div className="flex flex-col gap-1">
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick(e.target.files?.[0])} className="text-sm" />
            {settings.logo_url && !logo && <button className="text-left text-xs text-red-600" onClick={() => save(true)}>Remove logo</button>}
          </div>
        </div>
        <label className="mt-4 block text-sm font-medium text-ink">Brand colour</label>
        <div className="mt-1 flex items-center gap-2">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 rounded border border-line" />
          <input className={field} value={color} onChange={(e) => setColor(e.target.value)} />
        </div>
        <label className="mt-4 block text-sm font-medium text-ink">Support email (parents reply here)</label>
        <input className={cn(field, "mt-1 w-full")} type="email" value={support} onChange={(e) => setSupport(e.target.value)} placeholder="hello@yourinstitute.com" />
        <div className="mt-5 flex items-center gap-3">
          <Button onClick={() => save()} loading={busy}>Save branding</Button>
          {msg && <span className="text-sm text-ink-muted">{msg}</span>}
        </div>
      </div>
      <div className="card p-6">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><BookOpen size={18} /> Notenix library</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Ready-made courses from the Notenix question bank that your students can practise on their own. Everything your
          tutors make stays private to your institute.
        </p>
        {settings.library_courses.length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {settings.library_courses.map((c) => <Badge key={c.key} tone="brand">{c.name}</Badge>)}
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-muted">No library courses on your plan yet. Your students see the work your tutors assign.</p>
        )}
        <p className="mt-4 text-xs text-ink-subtle">To add courses or seats, contact the Notenix team.</p>
      </div>
    </div>
  );
}
