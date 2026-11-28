"use client";
import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { partnersAPI } from "@/lib/api";
import { Button } from "./ui/Button";
import { Input, Field } from "./ui/Input";

// Sign-up form for Notenix Campus Partners. An admin approves each application by hand and the
// partner's code (first name + last two phone digits, e.g. RAHUL47) is emailed to them.
export default function PartnerForm() {
  const [f, setF] = useState({ full_name: "", email: "", whatsapp: "", college: "", city: "", upi_id: "" });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await partnersAPI.apply({ ...f, city: f.city || undefined });
      setDone(true);
    } catch (err: any) {
      const d = err.response?.data?.detail;
      setError(typeof d === "string" ? d : "Couldn't send your application. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="card p-6 sm:p-8" role="status">
        <CheckCircle2 size={32} className="text-emerald-600" />
        <h3 className="mt-3 text-xl font-bold text-ink">Application received</h3>
        <p className="mt-2 text-ink-muted">
          Thanks, {f.full_name.split(" ")[0] || "there"}. We check every application by hand, usually within 24 hours.
          Once you&apos;re approved, your partner code is emailed to <b className="text-ink">{f.email}</b>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-5 p-6 sm:p-8">
      <div>
        <h2 className="text-xl font-bold text-ink">Get your partner code</h2>
        <p className="mt-1 text-sm text-ink-muted">Free to join. Takes 2 minutes.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          <Input required value={f.full_name} onChange={set("full_name")} maxLength={120} placeholder="e.g. Rahul Sharma" autoComplete="name" />
        </Field>
        <Field label="WhatsApp number" hint="Your code uses its last 2 digits">
          <Input required type="tel" value={f.whatsapp} onChange={set("whatsapp")} placeholder="98765 43210" autoComplete="tel" />
        </Field>
        <Field label="Email" hint="Your code is sent here">
          <Input required type="email" value={f.email} onChange={set("email")} placeholder="you@example.com" autoComplete="email" />
        </Field>
        <Field label="UPI ID" hint="Where we send your earnings">
          <Input required value={f.upi_id} onChange={set("upi_id")} maxLength={80} placeholder="rahul@okaxis" />
        </Field>
        <Field label="College">
          <Input required value={f.college} onChange={set("college")} maxLength={160} placeholder="e.g. Hindu College, DU" />
        </Field>
        <Field label="City (optional)">
          <Input value={f.city} onChange={set("city")} maxLength={80} placeholder="e.g. Delhi" />
        </Field>
      </div>
      <label className="flex items-start gap-3 text-sm text-ink-muted">
        <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-brand-600" />
        <span>
          I agree to the partner rules below: I&apos;m paid only for students whose payment is confirmed, and I
          won&apos;t use my own code. I also agree to the <a href="/terms" className="underline">terms</a> and{" "}
          <a href="/privacy" className="underline">privacy policy</a>.
        </span>
      </label>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
        <Send size={16} /> Apply to be a partner
      </Button>
    </form>
  );
}
