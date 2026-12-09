"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, GraduationCap, Wallet, CheckSquare, Plus, KeyRound, Copy, Pause, Play, ExternalLink, Trash2, Link2 } from "lucide-react";
import { getUser } from "@/lib/api";
import { coursesAPI, type Course } from "@/lib/coursesApi";
import { platformAPI, moneyLine, PLANS, type PlatformOrg, type PlatformSummary } from "@/lib/orgApi";
import CoursePicker from "@/components/CoursePicker";
import { PageContainer, PageHeader, StatCard, Spinner, EmptyState } from "@/components/ui/Page";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { relativeTime, cn } from "@/lib/utils";

const field = "rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500";
const err = (e: any, fallback: string) => e?.response?.data?.detail || fallback;

/** Super-admin: every institute on Notenix, what they pay and how much they use it. */
export default function InstitutesPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<PlatformSummary | null>(null);
  const [orgs, setOrgs] = useState<PlatformOrg[] | null>(null);
  const [catalogue, setCatalogue] = useState<Course[]>([]);
  const [created, setCreated] = useState<{ name: string; login: string; password: string } | null>(null);
  const [editing, setEditing] = useState<PlatformOrg | null>(null);

  const [problem, setProblem] = useState("");
  const load = () => {
    Promise.all([platformAPI.summary(), platformAPI.orgs()])
      .then(([s, o]) => { setSummary(s.data); setOrgs(o.data); setProblem(""); })
      .catch((e) => setProblem(err(e, "Couldn't load the institutes. Please sign in again.")));
  };
  useEffect(() => {
    const u = getUser();
    if (!u?.is_super_admin) { router.replace("/dashboard"); return; }
    load();
    coursesAPI.catalogue().then((r) => setCatalogue(r.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (problem) return <PageContainer><EmptyState icon={Building2} title="Institutes" desc={problem} /></PageContainer>;
  if (!summary || !orgs) return <Spinner label="Loading institutes…" />;

  return (
    <PageContainer>
      <PageHeader icon={Building2} title="Institutes"
        subtitle="Every tutoring company running on Notenix: what they pay, how many students they have, and how much they use it." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue, last 30 days" value={moneyLine(summary.monthly_revenue)}
          hint={`Fees + money collected · all time collected: ${moneyLine(summary.collected_all)}`} icon={Wallet} />
        <StatCard label="Institutes" value={summary.institutes} hint={`${summary.institutes - summary.active_institutes} paused`} icon={Building2} />
        <StatCard label="Their students" value={summary.students}
          hint={`${summary.active_students_7d} active this week · ${summary.teachers} tutors`} icon={GraduationCap} />
        <StatCard label="Tests done (30 days)" value={summary.tests_completed_30d}
          hint={`${summary.awaiting_marking} waiting to be marked`} icon={CheckSquare} />
      </div>

      {created && (
        <div className="card mt-6 border-amber-200 bg-amber-50/60 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-ink"><KeyRound size={16} /> {created.name} is ready</h2>
          <p className="mt-1 text-sm text-ink-muted">Send their admin these sign-in details. The password isn't stored, so copy it now.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-sm">
            <span>{created.login}</span><span>{created.password}</span>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(`${created.login}\n${created.password}`)}><Copy size={14} /> Copy</Button>
            <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>Done</Button>
          </div>
        </div>
      )}

      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-line p-4"><h2 className="font-semibold text-ink">All institutes</h2></div>
        {orgs.length === 0 ? (
          <div className="p-6"><EmptyState icon={Building2} title="No institutes yet" desc="Create the first one below." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-ink-subtle">
                <tr><th className="px-4 py-2">Institute</th><th className="px-4 py-2">Plan</th><th className="px-4 py-2 text-right">Fee / month</th><th className="px-4 py-2 text-right">Collected 30d</th>
                  <th className="px-4 py-2 text-right">Students</th><th className="px-4 py-2 text-right">Active 7d</th><th className="px-4 py-2 text-right">Tutors</th>
                  <th className="px-4 py-2 text-right">Tests</th><th className="px-4 py-2 text-right">Done 30d</th><th className="px-4 py-2">Last seen</th><th className="px-4 py-2"></th></tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id} className={cn("border-t border-line", !o.is_active && "opacity-60")}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-ink">{o.name} {o.is_home && <Badge tone="brand" className="ml-1">{o.is_virtual ? "Direct" : "Home"}</Badge>}
                        {!o.is_active && <Badge tone="danger" className="ml-1">Paused</Badge>}</div>
                      <div className="text-xs text-ink-subtle">{o.slug}{o.country ? ` · ${o.country}` : ""}</div>
                    </td>
                    <td className="px-4 py-2.5"><Badge tone={o.plan === "pilot" ? "warning" : "brand"}>{o.plan || "—"}</Badge>
                      {o.pdf_upload && <Badge tone="neutral" className="ml-1">PDF</Badge>}
                      {o.kind === "school" && <Badge tone="success" className="ml-1">School{o.curriculum === "cbse" ? " · CBSE" : ""}</Badge>}</td>
                    <td className="px-4 py-2.5 text-right">{o.monthly_fee ? `${o.fee_currency || "USD"} ${o.monthly_fee}` : "—"}</td>
                    <td className="px-4 py-2.5 text-right" title={`All time: ${moneyLine(o.collected_all)}`}>
                      {Object.keys(o.collected_30d).length ? moneyLine(o.collected_30d) : "—"}</td>
                    <td className="px-4 py-2.5 text-right">{o.students}{o.max_students ? <span className="text-ink-subtle"> / {o.max_students}</span> : null}</td>
                    <td className="px-4 py-2.5 text-right">{o.active_students_7d}</td>
                    <td className="px-4 py-2.5 text-right">{o.teachers + o.admins}</td>
                    <td className="px-4 py-2.5 text-right">{o.tests}</td>
                    <td className="px-4 py-2.5 text-right">{o.tests_completed_30d}</td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">{o.last_active ? relativeTime(o.last_active) : "Never"}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" href={o.is_home ? "/admin" : `/institute?org_id=${o.id}`}><ExternalLink size={14} /> Open</Button>
                        {!o.is_virtual && <Button size="sm" variant="ghost" onClick={() => setEditing(o)}>Edit</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && <EditOrg org={editing} catalogue={catalogue} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {editing && !editing.is_home && <RenameOrg org={editing} onRenamed={() => { setEditing(null); load(); }} />}
      {editing && !editing.is_home && <DeleteOrg org={editing} onDeleted={() => { setEditing(null); load(); }} />}
      <CreateOrg catalogue={catalogue} onCreated={(c) => { setCreated(c); load(); }} />
    </PageContainer>
  );
}

function CourseList({ catalogue, value, onChange }: { catalogue: Course[]; value: string[]; onChange: (v: string[]) => void }) {
  const name = (k: string) => catalogue.find((c) => c.key === k)?.name || k;
  return (
    <div>
      <CoursePicker catalogue={catalogue} value="" exclude={value} placeholder="Add a library course…"
        onChange={(k) => k && onChange([...value, k])} className={cn(field, "w-full")} />
      <div className="mt-2 flex flex-wrap gap-2">
        {value.map((k) => (
          <button key={k} type="button" onClick={() => onChange(value.filter((x) => x !== k))}>
            <Badge tone="brand">{name(k)} ×</Badge>
          </button>
        ))}
        {!value.length && <span className="text-xs text-ink-subtle">None: students only see work their tutors assign.</span>}
      </div>
    </div>
  );
}

function CreateOrg({ catalogue, onCreated }: { catalogue: Course[]; onCreated: (c: { name: string; login: string; password: string }) => void }) {
  const [f, setF] = useState({ name: "", slug: "", country: "", plan: "pilot", max_students: "", monthly_fee: "", fee_currency: "USD",
    support_email: "", admin_name: "", kind: "institute", curriculum: "" });
  const [courses, setCourses] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  // Suggest the short name from the institute name until it's typed by hand.
  const [slugTouched, setSlugTouched] = useState(false);
  useEffect(() => {
    if (!slugTouched) setF((x) => ({ ...x, slug: x.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) }));
  }, [f.name, slugTouched]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const { data } = await platformAPI.create({
        name: f.name, slug: f.slug, country: f.country || undefined, plan: f.plan,
        max_students: f.max_students ? Number(f.max_students) : null, library_courses: courses,
        support_email: f.support_email || undefined, monthly_fee: f.monthly_fee ? Number(f.monthly_fee) : null,
        fee_currency: f.fee_currency, admin_name: f.admin_name, kind: f.kind as "institute" | "school",
        curriculum: f.kind === "school" ? f.curriculum || undefined : undefined,
      });
      onCreated({ name: data.org.name, login: data.admin.login, password: data.password });
      setF({ ...f, name: "", slug: "", country: "", max_students: "", monthly_fee: "", support_email: "", admin_name: "" });
      setSlugTouched(false); setCourses([]);
    } catch (e2) {
      setError(err(e2, "Couldn't create the institute."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mt-6 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Plus size={18} /> Add an institute</h2>
      <p className="mt-1 text-sm text-ink-muted">Creates the institute and its first admin. Their people sign in as name@shortname.notenix.com.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <input className={field} value={f.name} onChange={set("name")} placeholder="Institute name" required />
        <div className="flex items-center rounded-lg border border-line bg-white pr-3 text-sm focus-within:border-brand-500">
          <input className="w-full rounded-lg px-3 py-2 outline-none" value={f.slug} placeholder="shortname" required
            onChange={(e) => { setSlugTouched(true); setF({ ...f, slug: e.target.value }); }} />
          <span className="whitespace-nowrap text-ink-subtle">.notenix.com</span>
        </div>
        <input className={field} value={f.admin_name} onChange={set("admin_name")} placeholder="Their admin's full name" required />
        <input className={field} value={f.country} onChange={set("country")} placeholder="Country" />
        <input className={field} type="email" value={f.support_email} onChange={set("support_email")} placeholder="Their support email" />
        <select className={field} value={f.kind} onChange={set("kind")} title="School = classes and year groups (Notenix for Schools)">
          <option value="institute">Tutoring institute</option>
          <option value="school">School (classes &amp; year groups)</option>
        </select>
        {f.kind === "school" && (
          <select className={field} value={f.curriculum} onChange={set("curriculum")}
            title="CBSE: Indian wording (Class 10, Section 10-A), India and the CBSE courses unless you pick courses below">
            <option value="">Curriculum: general / international</option>
            <option value="cbse">Curriculum: CBSE (India)</option>
          </select>
        )}
        <select className={field} value={f.plan} onChange={set("plan")}>{PLANS.map((p) => <option key={p} value={p}>{p}</option>)}</select>
        <input className={field} type="number" min={1} value={f.max_students} onChange={set("max_students")} placeholder="Student seats (blank = no limit)" />
        <div className="flex gap-2">
          <input className={cn(field, "w-full")} type="number" min={0} step="0.01" value={f.monthly_fee} onChange={set("monthly_fee")} placeholder="Pays per month" />
          <input className={cn(field, "w-20")} value={f.fee_currency} onChange={set("fee_currency")} maxLength={3} />
        </div>
      </div>
      <div className="mt-4">
        <label className="text-sm font-medium text-ink">Notenix library courses on their plan</label>
        <div className="mt-1"><CourseList catalogue={catalogue} value={courses} onChange={setCourses} /></div>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <Button type="submit" className="mt-4" loading={busy}>Create institute</Button>
    </form>
  );
}

function EditOrg({ org, catalogue, onClose, onSaved }: { org: PlatformOrg; catalogue: Course[]; onClose: () => void; onSaved: () => void }) {
  const [plan, setPlan] = useState(org.plan || "pilot");
  const [seats, setSeats] = useState(org.max_students ? String(org.max_students) : "");
  const [fee, setFee] = useState(org.monthly_fee != null ? String(org.monthly_fee) : "");
  const [cur, setCur] = useState(org.fee_currency || "USD");
  const [courses, setCourses] = useState(org.library_courses.map((c) => c.key));
  const [pdf, setPdf] = useState(!!org.pdf_upload);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (extra: { is_active?: boolean } = {}) => {
    setBusy(true); setError("");
    try {
      await platformAPI.update(org.id, {
        plan, library_courses: courses, fee_currency: cur, pdf_upload: pdf, monthly_fee: fee ? Number(fee) : 0,
        ...(seats ? { max_students: Number(seats) } : { clear_max_students: true }), ...extra,
      });
      onSaved();
    } catch (e) {
      setError(err(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mt-6 border-brand-200 p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-ink">Edit {org.name}</h2>
        <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm text-ink-muted">Plan
          <select className={cn(field, "mt-1 w-full")} value={plan} onChange={(e) => setPlan(e.target.value)}>{PLANS.map((p) => <option key={p}>{p}</option>)}</select>
        </label>
        <label className="text-sm text-ink-muted">Student seats
          <input className={cn(field, "mt-1 w-full")} type="number" min={1} value={seats} onChange={(e) => setSeats(e.target.value)} placeholder="No limit" />
        </label>
        <label className="text-sm text-ink-muted">Pays per month
          <input className={cn(field, "mt-1 w-full")} type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} />
        </label>
        <label className="text-sm text-ink-muted">Currency
          <input className={cn(field, "mt-1 w-full")} value={cur} maxLength={3} onChange={(e) => setCur(e.target.value)} />
        </label>
      </div>
      <div className="mt-4"><label className="text-sm font-medium text-ink">Library courses</label>
        <div className="mt-1"><CourseList catalogue={catalogue} value={courses} onChange={setCourses} /></div></div>
      <label className="mt-4 flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={pdf} onChange={(e) => setPdf(e.target.checked)} />
        Tutors can build tests from a PDF or image <span className="text-ink-subtle">(read by AI)</span>
      </label>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => save()} loading={busy}>Save</Button>
        {org.is_home ? null : org.is_active ? (
          <Button variant="danger" onClick={() => save({ is_active: false })} disabled={busy}><Pause size={14} /> Pause institute</Button>
        ) : (
          <Button variant="secondary" onClick={() => save({ is_active: true })} disabled={busy}><Play size={14} /> Switch back on</Button>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-subtle">Pausing signs everyone at the institute out and stops them signing in. Nothing is deleted.</p>
    </div>
  );
}

/** Move an institute to a new address. Every login ID moves with it (name@new.notenix.com). */
function RenameOrg({ org, onRenamed }: { org: PlatformOrg; onRenamed: () => void }) {
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ from: string; to: string; renamed: number } | null>(null);
  const next = slug.trim().toLowerCase();
  const go = async () => {
    if (!confirm(`Move ${org.name} to ${next}.notenix.com? Every login ID changes to name@${next}.notenix.com.`)) return;
    setBusy(true); setError("");
    try {
      const r = await platformAPI.rename(org.id, next);
      setDone({ from: r.data.old_slug, to: r.data.org.slug, renamed: r.data.renamed });
    } catch (e) {
      setError(err(e, "Couldn't change the address."));
    } finally {
      setBusy(false);
    }
  };
  if (done) return (
    <div className="card mt-4 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Link2 size={17} /> Moved to {done.to}.notenix.com</h2>
      <p className="mt-1 text-sm text-ink-muted">
        {done.renamed} login ID{done.renamed === 1 ? "" : "s"} now end in @{done.to}.notenix.com (same passwords).
        Next: in Cloudflare add a CNAME <b>{done.to}</b> → cname.vercel-dns.com (DNS only), add {done.to}.notenix.com in Vercel,
        and set {done.from}.notenix.com in Vercel to redirect to it.
      </p>
      <Button className="mt-3" variant="secondary" onClick={onRenamed}>Done</Button>
    </div>
  );
  return (
    <div className="card mt-4 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Link2 size={17} /> Change address</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Now <b className="font-mono">{org.slug}.notenix.com</b>. Every login ID moves with the address
        (name@{org.slug}.notenix.com becomes name@<i>new</i>.notenix.com); passwords stay the same. Tell the institute before you do it.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input className={field} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="newname" />
        <span className="text-sm text-ink-muted">.notenix.com</span>
        <Button onClick={go} loading={busy} disabled={!next || next === org.slug}><Link2 size={14} /> Change address</Button>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** Permanently delete an institute: only after typing its short name. */
function DeleteOrg({ org, onDeleted }: { org: PlatformOrg; onDeleted: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async () => {
    setBusy(true); setError("");
    try {
      await platformAPI.remove(org.id, typed.trim());
      onDeleted();
    } catch (e) {
      setError(err(e, "Couldn't delete the institute."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card mt-4 border-red-200 bg-red-50/50 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-red-700"><Trash2 size={17} /> Delete {org.name}</h2>
      <p className="mt-1 text-sm text-ink-muted">
        This permanently deletes the institute and everything in it: {org.students} students, {org.teachers + org.admins} staff,
        their tests, marks, notes and homework. It can't be undone. To stop access but keep the data, pause it instead.
      </p>
      <label className="mt-4 block text-sm text-ink">Type <b className="font-mono">{org.slug}</b> to confirm</label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input className={field} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={org.slug} />
        <Button variant="danger" onClick={go} loading={busy} disabled={typed.trim().toLowerCase() !== org.slug}>
          <Trash2 size={14} /> Delete permanently
        </Button>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
