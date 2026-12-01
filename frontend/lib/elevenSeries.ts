// Notenix 11+ Mock Series (2027). Keep in step with backend/services/eleven_series.py.

export const ELEVEN = {
  name: "11+ Mock Series",
  year: "2027",
  examWindow: "September 2027",
  price: 199,
  earlyPrice: 199, // one price, no early bird
  earlyUntil: "2026-12-01T00:00:00Z",
  earlyLabel: "",
  opensAt: "8 p.m. UK time",
};

export type ElevenRow = { date: string; day: string; month: string; kind: "mock" | "deadline" | "exam"; title: string; detail?: string; at: string };

// One mock every 3 days at 8 p.m. UK (20:00 UTC), from Tue 1 Dec 2026. Keep in step with backend MOCKS.
export const ELEVEN_SCHEDULE: ElevenRow[] = [
  { day: "Tue", date: "1 Dec", month: "December", kind: "mock", title: "Mock 1", detail: "Launch mock · Standard", at: "2026-12-01T20:00:00Z" },
  { day: "Fri", date: "4 Dec", month: "December", kind: "mock", title: "Mock 2", detail: "Standard", at: "2026-12-04T20:00:00Z" },
  { day: "Mon", date: "7 Dec", month: "December", kind: "mock", title: "Mock 3", detail: "Standard", at: "2026-12-07T20:00:00Z" },
  { day: "Thu", date: "10 Dec", month: "December", kind: "mock", title: "Mock 4", detail: "Standard", at: "2026-12-10T20:00:00Z" },
  { day: "Sun", date: "13 Dec", month: "December", kind: "mock", title: "Mock 5", detail: "Standard", at: "2026-12-13T20:00:00Z" },
  { day: "Wed", date: "16 Dec", month: "December", kind: "mock", title: "Mock 6", detail: "Standard", at: "2026-12-16T20:00:00Z" },
  { day: "Sat", date: "19 Dec", month: "December", kind: "mock", title: "Mock 7", detail: "Standard", at: "2026-12-19T20:00:00Z" },
  { day: "Tue", date: "22 Dec", month: "December", kind: "mock", title: "Mock 8", detail: "Exam level", at: "2026-12-22T20:00:00Z" },
  { day: "Fri", date: "25 Dec", month: "December", kind: "mock", title: "Mock 9", detail: "Exam level", at: "2026-12-25T20:00:00Z" },
  { day: "Mon", date: "28 Dec", month: "December", kind: "mock", title: "Mock 10 · Final mock", detail: "Exam level", at: "2026-12-28T20:00:00Z" },
  { day: "", date: "June–July 2027", month: "June", kind: "deadline", title: "11+ registration in most areas", detail: "Register on your council or school website", at: "2027-06-01T00:00:00Z" },
  { day: "", date: "Sept 2027", month: "September", kind: "exam", title: "11+ tests in most grammar-school areas", detail: "Good luck!", at: "2027-09-01T00:00:00Z" },
];

export function elevenPrice(now: Date = new Date()): { amount: number; early: boolean } {
  const early = now < new Date(ELEVEN.earlyUntil);
  return { amount: early ? ELEVEN.earlyPrice : ELEVEN.price, early };
}
