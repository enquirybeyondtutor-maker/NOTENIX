// CBSE board pass packs (India, agreed Nov 2026). Keep in sync with backend/services/cbse.py.
export const CBSE_PACKS = [
  { key: "c10-single", label: "Class 10: Maths or Science", price: 499, discount: 50, commission: 75 },
  { key: "c10-duo", label: "Class 10: Maths + Science", price: 799, discount: 100, commission: 150 },
  { key: "c12-single", label: "Class 12: one subject", price: 599, discount: 50, commission: 100 },
  { key: "c12-trio", label: "Class 12: PCM or PCB", price: 1199, discount: 100, commission: 200 },
] as const;

// Subject choice for each pack (one-option packs need no choice). Keys match backend OPTIONS.
export const PACK_OPTIONS: Record<string, { key: string; label: string }[]> = {
  "c10-single": [{ key: "maths", label: "Maths" }, { key: "science", label: "Science" }],
  "c10-duo": [{ key: "both", label: "Maths + Science" }],
  "c12-single": [{ key: "physics", label: "Physics" }, { key: "chemistry", label: "Chemistry" }, { key: "maths", label: "Maths" }, { key: "biology", label: "Biology" }],
  "c12-trio": [{ key: "pcm", label: "PCM (Physics, Chemistry, Maths)" }, { key: "pcb", label: "PCB (Physics, Chemistry, Biology)" }],
};

export const BOARD_START = "2027-02-16"; // CBSE 2027 Class 10 and 12 board exams begin
export const MARKED_PER_COURSE = 4;     // tutor-marked papers per subject
export const BONUS_EVERY = 5;
export const CERTIFICATE_AT = 20;

export function daysToBoards(now = new Date()): number {
  const start = new Date(`${BOARD_START}T00:00:00+05:30`);
  return Math.max(0, Math.ceil((start.getTime() - now.getTime()) / 86_400_000));
}

// What a partner earns for n paid students of one pack: every BONUS_EVERY-th pays double.
export function earningsFor(n: number, commission: number): number {
  return (n + Math.floor(n / BONUS_EVERY)) * commission;
}
