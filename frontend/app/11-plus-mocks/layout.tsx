import type { Metadata } from "next";
import { SITE } from "@/lib/site";

const title = "11+ Mock Series 2027: 10 GL-Style Mock Exams Online";
const description =
  "10 full GL-style 11+ mocks, one every 3 days through December: English, Maths, Verbal and Non-Verbal Reasoning, " +
  "timed on screen and marked instantly with an explanation for every question. £199 for the full series.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE}/11-plus-mocks` },
  openGraph: { type: "website", url: `${SITE}/11-plus-mocks`, siteName: "Notenix", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
