"use client";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { partnersAPI, PARTNER_TOKEN } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Page";

type Me = { full_name: string; college: string; code: string; students_paid: number; certificate: boolean; certificate_at: number; since: string | null };

// Printable Campus Ambassador certificate (Print → Save as PDF). Shown only once the partner has
// reached the student count; the server decides that.
export default function CertificatePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"loading" | "signin" | "ready">("loading");

  useEffect(() => {
    if (!localStorage.getItem(PARTNER_TOKEN)) { setState("signin"); return; }
    partnersAPI.me().then(({ data }) => { setMe(data); setState("ready"); }).catch(() => setState("signin"));
  }, []);

  if (state === "loading") return <div className="py-20"><Spinner label="Loading" /></div>;
  if (state === "signin" || !me) {
    return <div className="mx-auto max-w-md px-4 py-16 text-center"><p className="text-ink-muted">Please <a href="/earn/me" className="font-semibold text-brand-600 hover:underline">sign in to your dashboard</a> first.</p></div>;
  }
  if (!me.certificate) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-ink">Almost there!</h1>
        <p className="mt-2 text-ink-muted">The certificate unlocks at {me.certificate_at} students. You have {me.students_paid}.</p>
        <Button href="/earn/me" className="mt-5">Back to dashboard</Button>
      </div>
    );
  }

  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <style>{`@media print { @page { size: A4 landscape; margin: 0 } header, footer, nav, .no-print { display: none !important } body { background: #fff } .cert { box-shadow: none !important; margin: 0 !important } }`}</style>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Use Print, then choose <b>Save as PDF</b>.</p>
        <Button onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</Button>
      </div>
      <div className="cert relative mx-auto aspect-[297/210] w-full overflow-hidden rounded-xl bg-[#0B1F3A] p-[5%] text-white shadow-xl">
        <div className="absolute inset-[2.5%] rounded-lg border-2 border-[#F2B84B]/70" aria-hidden="true" />
        <div className="relative flex h-full flex-col items-center justify-center text-center">
          <div className="text-[clamp(10px,1.6vw,16px)] font-bold uppercase tracking-[0.3em] text-[#F2B84B]">Notenix · Beyond Tutors</div>
          <div className="mt-[3%] text-[clamp(22px,4.4vw,46px)] font-bold">Certificate of Achievement</div>
          <div className="mt-[3%] text-[clamp(11px,1.6vw,17px)] text-slate-300">This certifies that</div>
          <div className="mt-[1.5%] text-[clamp(24px,5vw,54px)] font-bold text-[#F2B84B]">{me.full_name}</div>
          <div className="mt-[1%] text-[clamp(11px,1.6vw,17px)] text-slate-300">{me.college}</div>
          <p className="mt-[3%] max-w-[75%] text-[clamp(11px,1.7vw,18px)] leading-relaxed text-slate-200">
            served as a <b className="text-white">Notenix Campus Ambassador</b> for the CBSE 2027 board season, helping{" "}
            <b className="text-white">{me.students_paid} students</b> prepare for their board exams with Notenix.
          </p>
          <div className="mt-[5%] flex w-[70%] items-end justify-between text-[clamp(10px,1.4vw,15px)] text-slate-300">
            <div className="text-left"><div className="font-semibold text-white">{today}</div><div>Date</div></div>
            <div className="text-right"><div className="font-semibold text-white">Notenix, Beyond Tutors</div><div>Partner code {me.code}</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
