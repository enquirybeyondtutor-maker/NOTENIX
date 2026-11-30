// Notenix GCSE Maths 2027 and IGCSE Maths 2027 courses. Keep in step with backend/services/maths_2027.py.

export const MATHS27 = {
  seasonPrice: 349,
  earlyPrice: 299,
  earlyUntil: "2026-12-06T00:00:00Z", // early bird ends after Sat 5 Dec (UK)
  earlyLabel: "Sat 5 Dec",
  monthPrice: 69,
  firstMock: "Sun 13 Dec",
};

export const MATHS27_COURSES: Record<string, { slug: string; name: string; short: string; examSlug: string; board: string; mock: string; tests: string }> = {
  gcse: {
    slug: "gcse", name: "GCSE Maths 2027 Course", short: "GCSE Maths", examSlug: "gcse-maths",
    board: "Edexcel GCSE Maths (1MA1), Higher tier",
    mock: "a full 1 h 30 min paper every Sunday, rotating Papers 1, 2 and 3",
    tests: "A test on each of the 58 Higher-tier topics",
  },
  igcse: {
    slug: "igcse", name: "IGCSE Maths 2027 Course", short: "IGCSE Maths", examSlug: "igcse-maths",
    board: "Edexcel International GCSE Maths A (4MA1), Higher tier",
    mock: "a full 2-hour paper every Sunday, alternating Papers 1 and 2",
    tests: "A test on every IGCSE topic",
  },
};

export const MATHS27_FOR_EXAM: Record<string, string> = { "gcse-maths": "gcse", "igcse-maths": "igcse" };

export function seasonPrice(now: Date = new Date()): { amount: number; early: boolean } {
  const early = now < new Date(MATHS27.earlyUntil);
  return { amount: early ? MATHS27.earlyPrice : MATHS27.seasonPrice, early };
}
