import type { Metadata } from "next";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing: Practice Tests and Tutor-Marked Mocks",
  description: "Notenix pricing, shown in your local currency: GCSE £99 a subject or £349 for all four, SAT £99, other courses (IGCSE, A-Level, TMUA, ESAT) £149 a year, KS3 £169 to £209 a year depending on the year group. Tutor-led GCSE or IGCSE Maths 2027 course with a tutor-marked mock every week: £349 for the season or £69 a month. Practice papers, revision resources and timed tests, marked by tutors.",
  alternates: { canonical: `${SITE}/pricing` },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
