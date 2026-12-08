"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Lock, Mail, School, Layers, BarChart3, Send } from "lucide-react";
import { api, authAPI, saveAuth } from "@/lib/api";
import { Field, Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SchoolsMark } from "@/components/SchoolsSite";

// Sign-in for Notenix for Schools (schools.notenix.com/login; middleware.ts serves it there).
// Only school accounts (and the Notenix super-admin) may sign in here; everyone else is sent to
// notenix.com, so the schools address never turns into the normal Notenix app.

export default function SchoolsLoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      // name@<slug>.notenix.com: check it's a school before signing in, so a normal Notenix
      // student who tries here isn't signed out of their other device (one sign-in per student).
      const slug = /@([a-z0-9-]+)\.notenix\.com$/i.exec(login)?.[1];
      if (slug) {
        const org = await api.get(`/org/${slug.toLowerCase()}/public`).then((r) => r.data).catch(() => null);
        if (!org?.is_school) {
          setError("This sign-in is for schools on Notenix. Please sign in at notenix.com instead.");
          return;
        }
      }
      const { data } = await authAPI.login(login, password);
      const u = data.user;
      if (!u?.org?.is_school && !u?.is_super_admin) {
        setError("This sign-in is for schools on Notenix. Please sign in at notenix.com instead.");
        return;
      }
      saveAuth(data.access_token, u);
      router.push(u.role === "teacher" || u.role === "admin" ? "/school" : "/dashboard");
    } catch (err: any) {
      setError(err?.response?.data?.detail || "That user ID or password isn't right.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 to-brand-500 lg:block">
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-2 text-lg font-bold"><School size={22} /> Notenix for Schools</div>
          <div>
            <h2 className="max-w-md text-3xl font-bold leading-tight">Your classes, their work and their results.</h2>
            <ul className="mt-8 space-y-4 text-brand-50">
              <li className="flex items-center gap-3"><Layers size={18} /> Your classes and year groups</li>
              <li className="flex items-center gap-3"><Send size={18} /> Set work to a whole class at once</li>
              <li className="flex items-center gap-3"><BarChart3 size={18} /> See who&apos;s behind and which topics to reteach</li>
            </ul>
          </div>
          <p className="text-sm text-brand-200">© {new Date().getFullYear()} Notenix · A unit of Beyond Groups</p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8"><SchoolsMark /></div>
          <h1 className="text-2xl font-bold text-ink">Sign in to your school</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Use the user ID and password your school gave you.</p>

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="User ID">
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                <Input type="text" autoCapitalize="none" autoCorrect="off" value={login} required className="pl-9"
                  onChange={(e) => setLogin(e.target.value.trim())} placeholder="e.g. amy@yourschool.notenix.com" />
              </div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" className="pl-9" />
              </div>
              <p className="mt-1.5 text-xs text-ink-subtle">Forgot your password? Ask your teacher or school office to reset it.</p>
            </Field>
            <Button type="submit" loading={loading} size="lg" className="w-full">
              {loading ? "Signing in…" : <>Sign in <ArrowRight size={16} /></>}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
