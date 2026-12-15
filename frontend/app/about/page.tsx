import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import LegalPage from "@/components/LegalPage";
import { legalEntity } from "@/lib/legal";

export const metadata: Metadata = {
  title: "About Notenix",
  description:
    "Notenix is an online practice-test platform from Beyond Groups, the team behind Beyond Tutors: timed mocks, instant marks and tutor-marked papers for students worldwide.",
  alternates: { canonical: `${SITE}/about` },
};

export default function AboutPage() {
  const a = "text-brand-600 hover:underline";
  return (
    <LegalPage
      eyebrow="About us"
      title="About Notenix"
      updated="15 December 2026"
      intro="Notenix helps students practise for their exams online: timed, exam-style tests with instant marks, and full papers marked by real tutors."
    >
      <section>
        <h2>Who we are</h2>
        <p>
          Notenix is run by {legalEntity.operator}, {legalEntity.description} and based in {legalEntity.city}.{" "}
          {legalEntity.operator} also runs Beyond Tutors, which gives live one-to-one online tutoring to students in the
          UK, India, Australia, the US and elsewhere. Notenix grew out of the tests and homework our tutors set for
          their own students.
        </p>
      </section>

      <section>
        <h2>What Notenix offers</h2>
        <ul>
          <li>Practice tests and topic drills for GCSE, IGCSE, A-Level, SAT, TMUA, ESAT, TARA, KS3, HSC, VCE, QCE, WACE, NCEA and more.</li>
          <li>Instant marking for multiple-choice and short answers, with worked explanations.</li>
          <li>Written answers and full mock papers marked by tutors, with feedback.</li>
          <li>Grade estimates and progress reports for students and parents.</li>
          <li>Ask a Tutor: step-by-step help with homework questions.</li>
        </ul>
        <p>
          Plans and prices are on our <Link href="/pricing" className={a}>pricing page</Link>. You can try free
          sample questions without signing up.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Email <a href={`mailto:${legalEntity.email}`} className={a}>{legalEntity.email}</a>, call{" "}
          <a href={legalEntity.phoneHref} className={a}>{legalEntity.phone}</a>, or see our{" "}
          <Link href="/contact" className={a}>contact page</Link> for our full address.
        </p>
      </section>
    </LegalPage>
  );
}
