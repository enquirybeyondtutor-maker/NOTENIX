"use client";
import { useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { partnersAPI } from "@/lib/api";
import { CBSE_PACKS, BONUS_EVERY, daysToBoards, earningsFor } from "@/lib/cbse";
import { cn } from "@/lib/utils";

// Days until the CBSE boards. Rendered on the client so the number is today's, not the build's.
export function BoardCountdown({ className }: { className?: string }) {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => setDays(daysToBoards()), []);
  if (days === null || days <= 0) return null;
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl bg-white/5 p-1.5 pr-4 text-sm ring-1 ring-white/15 sm:inline-flex sm:rounded-full", className)}>
      <span className="shrink-0 whitespace-nowrap rounded-xl bg-[#F2B84B] px-3 py-1.5 font-bold text-[#0B1F3A] sm:rounded-full">{days} days</span>
      <span className="text-slate-200">until CBSE boards (16 Feb). Families are buying now.</span>
    </div>
  );
}

export function EarningsCalculator() {
  const [n, setN] = useState(10);
  const [pack, setPack] = useState<string>("c10-duo");
  const p = CBSE_PACKS.find((x) => x.key === pack)!;
  const total = earningsFor(n, p.commission);
  const bonuses = Math.floor(n / BONUS_EVERY);
  const plates = Math.floor(total / 150);

  return (
    <div className="card grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr]">
      <div>
        <label htmlFor="calc-n" className="flex items-baseline justify-between text-sm font-medium text-ink">
          <span>Students you refer</span>
          <span className="text-2xl font-bold text-brand-600">{n}</span>
        </label>
        <input id="calc-n" type="range" min={1} max={50} value={n} onChange={(e) => setN(Number(e.target.value))}
          className="mt-3 w-full accent-brand-600" />
        <div className="mt-1 flex justify-between text-xs text-ink-subtle"><span>1</span><span>50</span></div>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-ink">Most of them buy</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {CBSE_PACKS.map((x) => (
              <label key={x.key}
                className={cn("flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm ring-1 transition-colors",
                  pack === x.key ? "bg-brand-50 text-brand-700 ring-brand-300" : "text-ink-muted ring-line hover:bg-slate-50")}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="calc-pack" value={x.key} checked={pack === x.key} onChange={() => setPack(x.key)}
                    className="accent-brand-600" />
                  {x.label}
                </span>
                <span className="font-semibold">₹{x.commission}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col justify-center rounded-2xl bg-[#0B1F3A] p-6 text-white">
        <div className="text-sm text-slate-300">You&apos;d earn</div>
        <div className="mt-1 text-5xl font-bold text-[#F2B84B]">₹{total.toLocaleString("en-IN")}</div>
        <div className="mt-3 text-sm text-slate-300">
          {n} × ₹{p.commission}{bonuses > 0 && <> + {bonuses} double payout{bonuses > 1 ? "s" : ""}</>}
        </div>
        {plates > 0 && <div className="mt-4 border-t border-white/10 pt-4 text-sm text-slate-200">That&apos;s about <b className="text-white">{plates} plates of biryani</b>.</div>}
      </div>
    </div>
  );
}

type Leader = { name: string; college: string; students: number };

export function Leaderboard() {
  const [rows, setRows] = useState<Leader[] | null>(null);
  useEffect(() => { partnersAPI.leaderboard().then(({ data }) => setRows(data)).catch(() => setRows([])); }, []);
  const list = useMemo(() => rows ?? [], [rows]);
  if (rows === null) return null;
  return (
    <div className="card p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-700"><Trophy size={18} /></span>
        <div>
          <h3 className="font-bold text-ink">Top partners this week</h3>
          <p className="text-sm text-ink-muted">Students who joined and paid in the last 7 days.</p>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-ink-muted">The board is empty. Your name could be first.</p>
      ) : (
        <ol className="mt-5 divide-y divide-line">
          {list.map((r, i) => (
            <li key={`${r.name}-${i}`} className="flex items-center gap-4 py-3">
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                i === 0 ? "bg-[#F2B84B] text-[#0B1F3A]" : "bg-slate-100 text-ink-muted")}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-ink">{r.name}</div>
                <div className="truncate text-sm text-ink-muted">{r.college}</div>
              </div>
              <span className="text-sm font-semibold text-ink">{r.students} student{r.students === 1 ? "" : "s"}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
