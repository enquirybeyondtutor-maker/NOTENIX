"use client";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { partnersAPI, PARTNER_TOKEN } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Page";
import { Mark } from "@/components/ui/Logo";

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
      <style>{`@media print { @page { size: A4 landscape; margin: 0 } header, footer, nav, .no-print { display: none !important } body { background: #fff } .cert { box-shadow: none !important; margin: 0 !important; border-radius: 0 !important; width: 297mm !important; height: 210mm !important; max-width: none !important } * { -webkit-print-color-adjust: exact; print-color-adjust: exact } }`}</style>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Use Print, then choose <b>Save as PDF</b>.</p>
        <Button onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</Button>
      </div>
      <div className="cert relative mx-auto aspect-[297/210] w-full overflow-hidden rounded-xl bg-[#FFFDF8] text-[#151829] shadow-[0_30px_80px_-30px_rgba(21,24,41,0.45)] ring-1 ring-[#ECE6D6] [container-type:inline-size]">
        {/* violet + gold edge on the left, a giant faint Notenix mark as watermark */}
        <div aria-hidden="true" className="absolute inset-y-0 left-0 flex w-[2.2%]">
          <div className="flex-1 bg-[#5444DC]" /><div className="w-[30%] bg-[#F2B84B]" />
        </div>
        <Mark className="pointer-events-none absolute -bottom-[14%] -right-[6%] h-[78%] w-auto opacity-[0.05]" color="#5444DC" />
        <div aria-hidden="true" className="absolute inset-[3.2%] left-[5%] rounded-md border border-[#E6DFCC]" />

        <div className="relative flex h-full flex-col px-[8%] py-[6.5%]">
          <div className="flex items-start justify-between">
            <span className="flex items-center gap-[0.9cqw]">
              <span className="grid h-[3.6cqw] w-[3.6cqw] place-items-center rounded-[0.8cqw] bg-[#5444DC]">
                <Mark className="h-[2cqw] w-[2.1cqw]" color="#fff" />
              </span>
              <span className="text-[2.1cqw] font-bold tracking-tight">Notenix</span>
            </span>
            <span className="font-mono text-[1.15cqw] tracking-wider text-[#8a8574]">No. NX-CA-{me.code}</span>
          </div>

          <div className="mt-[5%] text-[1.25cqw] font-bold uppercase tracking-[0.32em] text-[#5444DC]">Certificate of achievement</div>
          <div className="mt-[1%] text-[5.4cqw] font-extrabold leading-[1] tracking-[-0.02em]">
            Campus <span className="text-[#E0A21B]">Ambassador</span>
          </div>

          <div className="mt-[4.5%] text-[1.4cqw] text-[#6b6757]">Proudly awarded to</div>
          <div className="mt-[0.6%] font-serif text-[4.6cqw] italic leading-[1.1] text-[#151829]">{me.full_name}</div>
          <div className="mt-[1%] h-[3px] w-[38%] rounded-full bg-gradient-to-r from-[#F2B84B] to-[#F2B84B]/0" />
          <p className="mt-[2.2%] max-w-[62%] text-[1.55cqw] leading-relaxed text-[#45423a]">
            for helping <b className="text-[#151829]">{me.students_paid} students</b> get ready for their CBSE board exams with Notenix,
            as a campus partner at <b className="text-[#151829]">{me.college}</b>.
          </p>

          <div className="mt-[3.5%] flex gap-[1.4cqw]">
            {[
              [String(me.students_paid), "students helped"],
              ["CBSE 2027", "board season"],
              [me.code, "partner code"],
            ].map(([v, k]) => (
              <div key={k} className="rounded-[0.8cqw] bg-white px-[1.6cqw] py-[1cqw] ring-1 ring-[#ECE6D6]">
                <div className="text-[1.9cqw] font-extrabold leading-none text-[#151829]">{v}</div>
                <div className="mt-[0.5cqw] text-[1cqw] font-semibold uppercase tracking-[0.14em] text-[#8a8574]">{k}</div>
              </div>
            ))}
          </div>

          <div className="mt-auto flex items-end justify-between">
            <div className="flex gap-[4cqw]">
              <div>
                <div className="font-serif text-[2.4cqw] italic leading-none text-[#5444DC]">Notenix</div>
                <div className="mt-[0.6cqw] w-[16cqw] border-t border-[#151829]/40 pt-[0.5cqw] text-[1.1cqw] text-[#6b6757]">Notenix Campus Team</div>
              </div>
              <div>
                <div className="text-[1.5cqw] font-semibold leading-none">{today}</div>
                <div className="mt-[0.9cqw] w-[13cqw] border-t border-[#151829]/40 pt-[0.5cqw] text-[1.1cqw] text-[#6b6757]">Date</div>
              </div>
            </div>

            {/* gold seal */}
            <svg viewBox="0 0 200 200" className="mr-[-1%] h-auto w-[15cqw] -rotate-6 drop-shadow-[0_6px_10px_rgba(224,162,27,0.35)]" role="img"
              aria-label={`Seal: ${me.students_paid} students, CBSE 2027`}>
              <defs><path id="seal-ring" d="M100,100 m-66,0 a66,66 0 1,1 132,0 a66,66 0 1,1 -132,0" /></defs>
              <polygon fill="#F2B84B" points={Array.from({ length: 48 }, (_, i) => {
                const a = (i / 48) * Math.PI * 2, r = i % 2 ? 90 : 98;
                return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`;
              }).join(" ")} />
              <circle cx="100" cy="100" r="82" fill="#FFF4D6" />
              <circle cx="100" cy="100" r="78" fill="none" stroke="#E0A21B" strokeWidth="1.5" />
              <circle cx="100" cy="100" r="52" fill="none" stroke="#E0A21B" strokeWidth="1.5" />
              <text fill="#9A6B05" fontSize="13" fontWeight="800" letterSpacing="3.2" fontFamily="Inter, Arial, sans-serif">
                <textPath href="#seal-ring" startOffset="0">CAMPUS AMBASSADOR · NOTENIX · CBSE 2027 ·</textPath>
              </text>
              <text x="100" y="104" textAnchor="middle" fill="#151829" fontSize="40" fontWeight="900" fontFamily="Inter, Arial, sans-serif">{me.students_paid}</text>
              <text x="100" y="124" textAnchor="middle" fill="#6b5a2c" fontSize="11" fontWeight="700" letterSpacing="2" fontFamily="Inter, Arial, sans-serif">STUDENTS</text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
