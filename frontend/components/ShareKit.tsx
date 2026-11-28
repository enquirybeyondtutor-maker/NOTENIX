"use client";
import { useEffect, useState } from "react";
import { Copy, Check, MessageCircle, Download } from "lucide-react";
import { partnersAPI } from "@/lib/api";
import { daysToBoards } from "@/lib/cbse";

const SITE_HOST = "notenix.com";
const linkFor = (code: string) => `${SITE_HOST}/boards?code=${code}`;

// Ready-made messages a campus partner can send. Typing their code (or opening /earn?code=RAHUL47,
// the link in their approval email) fills it into every message and into the poster.
function messages(code: string, freePaper: boolean) {
  const link = linkFor(code);
  const list = [
    {
      title: "To a student (English)",
      text:
        `Hey! Board exams are close. I'm sharing Notenix for CBSE Class 10 & 12 board practice: full papers in the latest CBSE pattern, ` +
        `instant marks with worked answers, and progress reports for parents.\n\n` +
        `My code ${code} gets you money off: ${link}`,
    },
    {
      title: "To a parent (Hinglish)",
      text:
        `Namaste aunty/uncle! Boards ke liye Notenix try kijiye: CBSE Class 10 & 12 ke full board papers, latest pattern mein. ` +
        `Turant marks aur har answer ka solution milta hai, aur aapko progress report bhi aati hai.\n\n` +
        `Mera code ${code} lagaiye, discount milega: ${link}`,
    },
    {
      title: "Short, for status or groups",
      text: `CBSE Class 10/12 boards? Practise full board papers on Notenix with instant marks. Code ${code} = money off. ${link}`,
    },
  ];
  if (freePaper) {
    list.unshift({
      title: "Start with a free paper",
      text:
        `Boards are coming! Try a full CBSE board paper free on Notenix: you get your marks instantly, with a worked answer for every question. ` +
        `If you like it, my code ${code} gets you money off the full pass: ${link}`,
    });
  }
  return list;
}

// A 1080×1920 status/story image with the partner's code, drawn on a canvas and downloaded as a PNG.
function drawPoster(code: string): Promise<Blob | null> {
  const W = 1080, H = 1920;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const NAVY = "#0B1F3A", GOLD = "#F2B84B", PANEL = "#132C4F";
  const font = (w: number, px: number) => `${w} ${px}px Inter, "Segoe UI", Arial, sans-serif`;
  const round = (rx: number, ry: number, rw: number, rh: number, r: number) => {
    x.beginPath(); x.moveTo(rx + r, ry); x.arcTo(rx + rw, ry, rx + rw, ry + rh, r); x.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
    x.arcTo(rx, ry + rh, rx, ry, r); x.arcTo(rx, ry, rx + rw, ry, r); x.closePath();
  };

  x.fillStyle = NAVY; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,0.06)";
  for (let gx = 24; gx < W; gx += 44) for (let gy = 24; gy < H; gy += 44) { x.beginPath(); x.arc(gx, gy, 2, 0, Math.PI * 2); x.fill(); }

  x.textAlign = "center";
  x.fillStyle = "#FFFFFF"; x.font = font(800, 64); x.fillText("Notenix", W / 2, 230);
  x.fillStyle = "#A9B8CE"; x.font = font(500, 34); x.fillText("CBSE board practice", W / 2, 285);

  const days = daysToBoards();
  if (days > 0) {
    const label = `Boards start in ${days} days`;
    x.font = font(700, 40); const tw = x.measureText(label).width + 80;
    round((W - tw) / 2, 380, tw, 84, 42); x.fillStyle = GOLD; x.fill();
    x.fillStyle = NAVY; x.fillText(label, W / 2, 436);
  }

  x.fillStyle = "#FFFFFF"; x.font = font(800, 104);
  ["Practise full", "CBSE board", "papers."].forEach((l, i) => x.fillText(l, W / 2, 640 + i * 118));

  const points = ["Class 10 & 12, latest CBSE pattern", "Instant marks + worked answers", "Progress reports for parents"];
  round(90, 1010, W - 180, 330, 36); x.fillStyle = PANEL; x.fill();
  x.textAlign = "left"; x.font = font(500, 40);
  points.forEach((p, i) => {
    const y = 1100 + i * 96;
    x.fillStyle = GOLD; x.beginPath(); x.arc(170, y - 13, 14, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#FFFFFF"; x.fillText(p, 210, y);
  });

  x.textAlign = "center";
  x.fillStyle = "#A9B8CE"; x.font = font(500, 40); x.fillText("Use my code for money off", W / 2, 1470);
  round(160, 1500, W - 320, 170, 40); x.fillStyle = GOLD; x.fill();
  x.fillStyle = NAVY; x.font = font(800, 104); x.fillText(code, W / 2, 1622);
  x.fillStyle = "#FFFFFF"; x.font = font(700, 48); x.fillText(linkFor(code), W / 2, 1770);

  return new Promise((res) => c.toBlob(res, "image/png"));
}

export default function ShareKit({ initialCode }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode || "");
  const [copied, setCopied] = useState<number | null>(null);
  const [freePaper, setFreePaper] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initialCode) {
      const c = new URLSearchParams(window.location.search).get("code");
      if (c) setCode(c.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12));
    }
    partnersAPI.config().then(({ data }) => setFreePaper(!!data.free_paper_url)).catch(() => {});
  }, [initialCode]);

  const shown = code || "YOURCODE";
  const copy = (i: number, text: string) =>
    navigator.clipboard?.writeText(text).then(() => { setCopied(i); setTimeout(() => setCopied(null), 1500); });

  const downloadPoster = async () => {
    if (!code) return;
    setBusy(true);
    const blob = await drawPoster(code);
    setBusy(false);
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `notenix-${code}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end gap-4">
        {!initialCode && (
          <label className="block w-full max-w-xs">
            <span className="text-sm font-medium text-ink">Your code</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
              placeholder="e.g. RAHUL47"
              className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-ink outline-none transition-all placeholder:normal-case placeholder:text-ink-subtle focus:border-brand-500 focus:ring-4 focus:ring-brand-600/10"
            />
          </label>
        )}
        <button type="button" onClick={downloadPoster} disabled={!code || busy}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132C4F] disabled:opacity-40">
          <Download size={16} /> {busy ? "Making your poster…" : "Download my status poster"}
        </button>
      </div>
      {!initialCode && <p className="mt-1.5 text-xs text-ink-subtle">Type your code once: the messages and the poster use it.</p>}

      <div className={`mt-6 grid gap-4 ${freePaper ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
        {messages(shown, freePaper).map((m, i) => (
          <div key={m.title} className="card flex flex-col p-5">
            <div className="text-sm font-semibold text-ink">{m.title}</div>
            <p className="mt-3 flex-1 whitespace-pre-line rounded-lg bg-[#E7F7EE] p-3.5 text-sm leading-relaxed text-slate-800">{m.text}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => copy(i, m.text)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-ink ring-1 ring-line transition-colors hover:bg-slate-50">
                {copied === i ? <><Check size={15} className="text-emerald-600" /> Copied</> : <><Copy size={15} /> Copy</>}
              </button>
              <a href={`https://wa.me/?text=${encodeURIComponent(m.text)}`} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1FA855] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#178A45]">
                <MessageCircle size={15} /> Send on WhatsApp
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
