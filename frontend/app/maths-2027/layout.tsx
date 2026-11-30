import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Join the GCSE or IGCSE Maths 2027 Course: Topic Tests and a Mock Every Sunday",
  description:
    "Enrol on the Notenix GCSE or IGCSE Maths 2027 course: a test on every topic, a full mock paper every Sunday marked by a tutor, " +
    "extra practice and a monthly parent report. £349 for the season (£299 by 5 December) or £69 a month.",
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
