"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Handshake, Check, X, Copy, Wallet, Receipt } from "lucide-react";
import { authAPI, partnersAPI } from "@/lib/api";
import { PageContainer, PageHeader, Spinner, EmptyState } from "@/components/ui/Page";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { relativeTime, cn } from "@/lib/utils";

type Partner = {
  id: number; full_name: string; email: string; whatsapp: string; college: string; city: string | null;
  upi_id: string; status: "pending" | "approved" | "rejected"; code: string | null; created_at: string | null;
};
type Ref = {
  id: number; reference: string; parent_name: string; student_name: string; whatsapp: string; email: string | null;
  pack_label: string; subjects: string; price: number; discount: number; status: "new" | "claimed" | "paid" | "cancelled"; code: string | null;
  claimed_at: string | null; upi_txn: string | null; user_id: number | null;
  partner: { id: number; name: string } | null; commission: number; is_bonus: boolean; payout_status: string | null;
  created_at: string | null;
};
type Login = { email: string; password: string | null; subjects: string; whatsapp_url?: string };
type Payout = { partner_id: number; name: string; code: string; upi_id: string; whatsapp: string; amount: number; students: number; bonuses: number };

const VIEWS = [
  { key: "partners", label: "Partners", icon: Handshake },
  { key: "requests", label: "Pass requests", icon: Receipt },
  { key: "payouts", label: "Tonight's payouts", icon: Wallet },
] as const;
type View = (typeof VIEWS)[number]["key"];

const wa = (n: string) => `https://wa.me/${n.replace(/\D/g, "")}`;

function Tabs<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void }) {
  return (
    <div className="mb-5 flex flex-wrap gap-2" role="tablist">
      {items.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={cn("rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
            value === t.key ? "bg-brand-600 text-white" : "bg-white text-ink-muted ring-1 ring-line hover:bg-slate-50")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export default function AdminPartnersPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("partners");
  const [partners, setPartners] = useState<Partner[]>([]);
  const [refs, setRefs] = useState<Ref[]>([]);
  const [pays, setPays] = useState<Payout[]>([]);
  const [pTab, setPTab] = useState<Partner["status"]>("pending");
  const [rTab, setRTab] = useState<"new" | "paid" | "cancelled">("new");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [login, setLogin] = useState<(Login & { student: string }) | null>(null);

  const loadAll = () => Promise.all([
    partnersAPI.list().then(({ data }) => setPartners(data)),
    partnersAPI.referrals().then(({ data }) => setRefs(data)),
    partnersAPI.payouts().then(({ data }) => setPays(data)),
  ]).catch(() => setError("Couldn't load partner data."));

  useEffect(() => {
    if (!localStorage.getItem("notenix_token")) { router.replace("/login"); return; }
    authAPI.me()
      .then(({ data }) => {
        if (!data.is_admin) { router.replace(data.role === "teacher" ? "/teacher" : "/dashboard"); return; }
        loadAll().then(() => setReady(true));
      })
      .catch(() => router.replace("/login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setError("");
    try { await fn(); await loadAll(); }
    catch (err: any) { setError(err.response?.data?.detail || "That didn't work. Please try again."); }
    finally { setBusy(null); }
  };

  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => { setCopied(text); setTimeout(() => setCopied(""), 1500); });

  if (!ready) return <PageContainer><Spinner label="Loading partners" /></PageContainer>;

  const owedTotal = pays.reduce((s, p) => s + p.amount, 0);
  const counts: Record<View, number> = {
    partners: partners.filter((p) => p.status === "pending").length,
    requests: refs.filter((r) => r.status === "new" || r.status === "claimed").length,
    payouts: pays.length,
  };

  return (
    <PageContainer>
      <PageHeader icon={Handshake} title="Campus partners"
        subtitle="Approve partners, confirm CBSE pass payments, and pay partners each evening."
        actions={<Button href="/admin" variant="secondary" size="sm">Back to admin</Button>} />

      <div className="mb-6 grid gap-2 sm:grid-cols-3">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" onClick={() => setView(v.key)}
            className={cn("card flex items-center gap-3 p-4 text-left transition-colors", view === v.key ? "ring-2 ring-brand-500" : "hover:bg-slate-50")}>
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600"><v.icon size={18} /></span>
            <span className="flex-1 font-semibold text-ink">{v.label}</span>
            {counts[v.key] > 0 && <Badge tone={v.key === "payouts" ? "success" : "warning"}>{v.key === "payouts" ? `₹${owedTotal}` : counts[v.key]}</Badge>}
          </button>
        ))}
      </div>

      {error && <p className="mb-4 text-sm text-red-600" role="alert">{error}</p>}

      {view === "partners" && (
        <>
          <Tabs value={pTab} onChange={setPTab} items={[
            { key: "pending", label: `To approve (${partners.filter((p) => p.status === "pending").length})` },
            { key: "approved", label: `Approved (${partners.filter((p) => p.status === "approved").length})` },
            { key: "rejected", label: `Rejected (${partners.filter((p) => p.status === "rejected").length})` },
          ]} />
          {partners.filter((p) => p.status === pTab).length === 0 ? (
            <EmptyState icon={Handshake} title="Nobody here yet" desc={pTab === "pending" ? "New applications from /earn show up here." : "None yet."} />
          ) : (
            <div className="space-y-3">
              {partners.filter((p) => p.status === pTab).map((p) => (
                <div key={p.id} className="card flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{p.full_name}</span>
                      {p.code && (
                        <button type="button" onClick={() => copy(p.code!)} aria-label={`Copy code ${p.code}`}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 font-mono text-sm font-bold text-amber-900 hover:bg-amber-200">
                          {p.code} <Copy size={12} />
                        </button>
                      )}
                      {copied && copied === p.code && <Badge tone="success">Copied</Badge>}
                    </div>
                    <div className="mt-1 text-sm text-ink-muted">{p.college}{p.city ? `, ${p.city}` : ""} · applied {p.created_at ? relativeTime(p.created_at) : ""}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
                      <a href={wa(p.whatsapp)} target="_blank" rel="noreferrer" className="hover:text-brand-600">{p.whatsapp}</a>
                      <a href={`mailto:${p.email}`} className="hover:text-brand-600">{p.email}</a>
                      <span>UPI: <b className="text-ink">{p.upi_id}</b></span>
                    </div>
                  </div>
                  {p.status === "pending" && (
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" loading={busy === `a${p.id}`} onClick={() => run(`a${p.id}`, () => partnersAPI.approve(p.id))}><Check size={14} /> Approve &amp; send code</Button>
                      <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => run(`r${p.id}`, () => partnersAPI.reject(p.id))}><X size={14} /> Reject</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {view === "requests" && (
        <>
          <Tabs value={rTab} onChange={setRTab} items={[
            { key: "new", label: `Waiting for payment (${refs.filter((r) => r.status === "new" || r.status === "claimed").length})` },
            { key: "paid", label: `Paid (${refs.filter((r) => r.status === "paid").length})` },
            { key: "cancelled", label: `Cancelled (${refs.filter((r) => r.status === "cancelled").length})` },
          ]} />
          {rTab === "new" && <p className="mb-4 text-sm text-ink-muted">Check Google Pay Business for the reference (NX-C…) and amount, then press Payment received. That makes the student&apos;s login, opens their subjects until 15 April, fixes any partner commission, and gives you a WhatsApp message with the login to send.</p>}
          {login && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5" role="status">
              <div className="font-semibold text-emerald-900">{login.student}&apos;s Board Pass is open ({login.subjects})</div>
              {login.password ? (
                <>
                  <p className="mt-1 text-sm text-emerald-900">Login ID <b className="font-mono">{login.email}</b> · Password <b className="font-mono">{login.password}</b>. The password is shown only now.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {login.whatsapp_url && (
                      <a href={login.whatsapp_url} target="_blank" rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1FA855] px-3 py-2 text-sm font-semibold text-white hover:bg-[#178A45]">
                        Send login on WhatsApp
                      </a>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => copy(`ID: ${login.email}\nPassword: ${login.password}`)}>
                      <Copy size={14} /> {copied.startsWith("ID:") ? "Copied" : "Copy login"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setLogin(null)}>Done</Button>
                  </div>
                </>
              ) : <p className="mt-1 text-sm text-emerald-900">Added to their existing login {login.email}.</p>}
            </div>
          )}
          {refs.filter((r) => (rTab === "new" ? r.status === "new" || r.status === "claimed" : r.status === rTab)).length === 0 ? (
            <EmptyState icon={Receipt} title="Nothing here" desc={rTab === "new" ? "Requests from /boards show up here." : "None yet."} />
          ) : (
            <div className="space-y-3">
              {refs.filter((r) => (rTab === "new" ? r.status === "new" || r.status === "claimed" : r.status === rTab))
                .sort((a, b) => Number(b.status === "claimed") - Number(a.status === "claimed")).map((r) => (
                <div key={r.id} className="card flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink">{r.reference}</span>
                      <span className="font-semibold text-ink">₹{r.price}</span>
                      <span className="text-sm text-ink-muted">{r.pack_label}: <b className="text-ink">{r.subjects}</b></span>
                      {r.status === "claimed" && <Badge tone="success">Says paid{r.upi_txn ? ` · UPI ${r.upi_txn}` : ""}</Badge>}
                      {r.code ? <Badge tone="brand">{r.code} · {r.partner?.name}</Badge> : <Badge>No code</Badge>}
                      {r.is_bonus && <Badge tone="warning">5th student: double</Badge>}
                    </div>
                    <div className="mt-1 text-sm text-ink-muted">
                      {r.student_name} (parent: {r.parent_name}) · {r.created_at ? relativeTime(r.created_at) : ""}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 text-sm text-ink-muted">
                      <a href={wa(r.whatsapp)} target="_blank" rel="noreferrer" className="hover:text-brand-600">{r.whatsapp}</a>
                      {r.email && <a href={`mailto:${r.email}`} className="hover:text-brand-600">{r.email}</a>}
                      {r.status === "paid" && r.partner && <span>Partner earns <b className="text-ink">₹{r.commission}</b>{r.payout_status === "paid_out" ? " (sent)" : " (tonight)"}</span>}
                    </div>
                  </div>
                  {(r.status === "new" || r.status === "claimed") && (
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" loading={busy === `c${r.id}`} onClick={() => run(`c${r.id}`, async () => {
                        const { data } = await partnersAPI.confirm(r.id);
                        if (data.login) setLogin({ ...data.login, student: r.student_name });
                      })}><Check size={14} /> Payment received</Button>
                      <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => run(`x${r.id}`, () => partnersAPI.cancel(r.id))}><X size={14} /> Cancel</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {view === "payouts" && (
        <>
          <p className="mb-4 text-sm text-ink-muted">
            Send each partner their amount by UPI, then press <b>Mark as sent</b>: they get an email and it moves out of this list.
            {owedTotal > 0 && <> Total tonight: <b className="text-ink">₹{owedTotal}</b>.</>}
          </p>
          {pays.length === 0 ? (
            <EmptyState icon={Wallet} title="Nothing to pay" desc="Confirmed payments with a partner code show up here." />
          ) : (
            <div className="space-y-3">
              {pays.map((p) => (
                <div key={p.partner_id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-2xl font-bold text-ink">₹{p.amount}</span>
                      <span className="font-semibold text-ink">{p.name}</span>
                      <Badge tone="brand">{p.code}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
                      <button type="button" onClick={() => copy(p.upi_id)} className="inline-flex items-center gap-1 font-semibold text-ink hover:text-brand-600">
                        UPI {p.upi_id} {copied === p.upi_id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                      </button>
                      <span>{p.students} student{p.students === 1 ? "" : "s"}{p.bonuses > 0 ? `, ${p.bonuses} double` : ""}</span>
                      <a href={wa(p.whatsapp)} target="_blank" rel="noreferrer" className="hover:text-brand-600">{p.whatsapp}</a>
                    </div>
                  </div>
                  <Button size="sm" loading={busy === `p${p.partner_id}`} onClick={() => run(`p${p.partner_id}`, () => partnersAPI.markPaidOut(p.partner_id))}>
                    <Check size={14} /> Mark as sent
                  </Button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
