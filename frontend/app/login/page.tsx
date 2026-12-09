"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, AlertCircle } from "lucide-react";
import { api, authAPI, saveAuth } from "@/lib/api";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import ReturnNote from "@/components/ReturnNote";
import { safeReturnTo } from "@/lib/utils";
import { instituteSlugFromHost } from "@/lib/instituteSite";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [returnTo, setReturnTo] = useState<string | null>(null);
  // An institute's sign-in page wears its branding: /login?org=alpha, or as soon as the user ID
  // typed ends in @alpha.notenix.com.
  const [orgSlug, setOrgSlug] = useState("");
  const [org, setOrg] = useState<{ name: string; logo_url: string | null; brand_color: string | null } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReturnTo(safeReturnTo(params.get("returnTo")));
    // Links in Notenix emails fill in the user ID: /login?id=name@notenix.com
    const id = (params.get("id") || "").trim().toLowerCase();
    if (/^[^@\s]{1,64}@[^@\s]{1,100}$/.test(id)) setEmail(id);
    // On an institute's own address (elaratuition.notenix.com) the address decides the branding.
    const o = instituteSlugFromHost(window.location.host) || (params.get("org") || "").trim().toLowerCase();
    if (/^[a-z0-9-]{3,32}$/.test(o)) setOrgSlug(o);
  }, []);
  useEffect(() => {
    const m = email.toLowerCase().match(/@([a-z0-9-]{3,32})\.notenix\.com$/);
    if (m) setOrgSlug(m[1]);
  }, [email]);
  useEffect(() => {
    if (!orgSlug) return;
    api.get(`/org/${orgSlug}/public`).then((r) => setOrg(r.data)).catch(() => setOrg(null));
  }, [orgSlug]);
  // No institute picked yet: neutral wording (Notenix serves many tutoring centres, not one).
  const who = org?.name || "your tutor";
  // Carries the pending destination (e.g. /pay) through register, verify and reset.
  const withReturn = (path: string, extra: Record<string, string> = {}) => {
    const qs = new URLSearchParams(extra);
    if (returnTo) qs.set("returnTo", returnTo);
    const s = qs.toString();
    return s ? `${path}?${s}` : path;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await authAPI.login(email, password);
      saveAuth(res.data.access_token, res.data.user);
      const role = res.data.user?.role;
      if (res.data.user?.needs_activation) {
        router.push("/activate");
        return;
      }
      router.push(returnTo || (role === "teacher" || role === "admin" ? "/teacher" : "/dashboard"));
    } catch (err: any) {
      const status = err.response?.status;
      const detail: string = err.response?.data?.detail || "";
      // Unverified account — send them to the verification screen (auto-resends a code).
      if (status === 403 && detail.toLowerCase().includes("verify")) {
        router.push(withReturn("/verify-email", { email: email.toLowerCase(), resend: "1" }));
        return;
      }
      setError(detail || "Login failed. Check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-brand-600 lg:block" style={org?.brand_color ? { background: org.brand_color } : undefined}>
        <div className="dotted-grid absolute inset-0 opacity-20" />
        <div className="relative flex h-full flex-col justify-between p-12">
          {org ? (
            org.logo_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={org.logo_url} alt={org.name} className="h-28 w-auto max-w-[240px] self-start object-contain drop-shadow-md" />
              : <span className="text-2xl font-bold text-white">{org.name}</span>
          ) : <Logo href="/" light />}
          <div>
            <h2 className="text-3xl font-bold leading-tight text-white">
              Practise, get marked, <br /> know what to do next.
            </h2>
            <p className="mt-4 max-w-sm text-brand-100">
              Homework, tests and class notes from {org ? `your ${org.name} tutor` : "your tutor"}, all in one place.
              Tutors sign in here too.
            </p>
          </div>
          <p className="text-sm text-brand-200">{org ? "Powered by Notenix" : <>© {new Date().getFullYear()} Notenix · A unit of Beyond Groups</>}</p>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            {org ? (
              // Phones get the institute's logo too (the brand panel with it is hidden below lg).
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {org.logo_url && <img src={org.logo_url} alt="" className="h-14 w-auto max-w-[140px] object-contain" />}
                <span className="text-xl font-bold" style={{ color: org.brand_color || undefined }}>{org.name}</span>
              </div>
            ) : <Logo href="/" />}
          </div>
          <h1 className="text-2xl font-bold text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Sign in with the Notenix user ID and password {org ? `${org.name} gave you` : "your tutor gave you"}.</p>
          <ReturnNote returnTo={returnTo} />

          {error && (
            <div className="mt-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <Field label="User ID">
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                <Input type="text" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value.trim())} required placeholder="Your Notenix user ID" className="pl-9" />
              </div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" className="pl-9" />
              </div>
              <p className="mt-1.5 text-xs text-ink-subtle">Forgot your password? Ask {who} to reset it.</p>
            </Field>
            <Button type="submit" loading={loading} size="lg" className="w-full"
              style={org?.brand_color ? { background: org.brand_color } : undefined}>
              {loading ? "Signing in…" : <>Sign in <ArrowRight size={16} /></>}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-muted">
            No login yet? Your tutor or tutoring centre will give you one.
          </p>
        </div>
      </main>
    </div>
  );
}
