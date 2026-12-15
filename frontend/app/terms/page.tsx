import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import LegalPage from "@/components/LegalPage";
import { legalEntity, operatorLine } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The terms for using Notenix practice tests, course plans, Ask a Tutor and tutor-marked mock tests.",
  alternates: { canonical: `${SITE}/terms` },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated="15 December 2026"
      intro="These terms explain what Notenix provides, what you can expect from us and what we expect from you. By creating an account you agree to them."
    >
      <section>
        <h2>Who runs Notenix</h2>
        <p>
          Notenix is operated by {operatorLine}. Tutor-marked tests are marked by tutors from Beyond Tutors, which
          is also run by {legalEntity.operator}. Contact us at <a href="mailto:support@notenix.com" className="text-brand-600 hover:underline">support@notenix.com</a> or
          on <a href={legalEntity.phoneHref} className="text-brand-600 hover:underline">{legalEntity.phone}</a>.
        </p>
        <p>Registered address: {legalEntity.address}.</p>
        <p>GSTIN {legalEntity.gstin} · Udyam {legalEntity.udyam}</p>
        <p>Notenix is an independent practice service. It is not affiliated with or endorsed by any exam board or test provider.</p>
      </section>

      <section>
        <h2>What you get</h2>
        <ul>
          <li><b className="text-ink">Free account:</b> free sample questions and diagnostics, tests a teacher or tutor assigns to you, and your results and progress.</li>
          <li><b className="text-ink">Course plans:</b> access to a course&apos;s practice tests, topic drills, notes and progress reports for the period you pay for, usually 12 months (for example GCSE, SAT, IGCSE, A-Level, TMUA, ESAT, TARA, HSC, VCE, QCE, WACE or NCEA).</li>
          <li><b className="text-ink">KS3 and other parent plans:</b> regular timed tests, notes, homework help and progress reports for parents, for the year or month you pay for. These start with a free trial.</li>
          <li><b className="text-ink">Ask a Tutor:</b> step-by-step answers from a tutor to homework questions, up to the number of questions in your plan, for 30 days or a year.</li>
          <li><b className="text-ink">Tutor-marked tests:</b> you request a mock, our team assigns one to your account, you sit it online, and a tutor marks your written answers and adds feedback. Written answers are marked by a tutor, not by AI. The price, or the fact that it is free, is shown before you send the request.</li>
        </ul>
        <p>What each plan includes and costs is set out on our <Link href="/pricing" className="text-brand-600 hover:underline">pricing page</Link> and on the course page you buy from.</p>
      </section>

      <section>
        <h2>Payment and access</h2>
        <ul>
          <li>Prices are shown on the pricing page and on the payment screen before you pay, in your local currency where we can.</li>
          <li>You can pay by card, UPI or bank transfer, from any country. Card payments are handled by our payment provider; we never see or store your card details.</li>
          <li>Every plan is a one-off payment for a fixed period. Nothing is a subscription and nothing renews automatically: when the period ends, access to the paid features stops unless you choose to pay again. Plans with a monthly price are paid one month at a time.</li>
          <li>Access is switched on in your Notenix account as soon as your payment is confirmed: within 24 hours of the payment reaching us, and usually much sooner. See our <Link href="/shipping" className="text-brand-600 hover:underline">shipping and delivery policy</Link>.</li>
          <li>Your bank may charge transfer or currency-conversion fees; these are not part of our price.</li>
          <li>Cancellations and refunds are covered in our <Link href="/refunds" className="text-brand-600 hover:underline">cancellation and refund policy</Link>.</li>
        </ul>
      </section>

      <section>
        <h2>Marks, grades and feedback</h2>
        <p>
          Automatic marks and grade estimates are a guide to help you practise. They are not official
          results and do not predict the grade you will receive. Grade boundaries change from year to year.
        </p>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>Keep your password private. You are responsible for activity on your account.</li>
          <li>Students under 13 need a parent or guardian to create the account or agree to these terms.</li>
          <li>Do your own work in tests, and do not share, copy or resell Notenix questions.</li>
          <li>We may suspend accounts that misuse the service or try to break it.</li>
        </ul>
      </section>

      <section>
        <h2>Our content</h2>
        <p>Questions, explanations and reports on Notenix are our original work. You may use them for your own study.</p>
      </section>

      <section>
        <h2>Liability and law</h2>
        <p>
          Nothing in these terms limits rights you have under consumer law where you live. Otherwise our total
          liability is limited to the fees you paid for the service concerned. These terms are governed by the laws of India.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          If we change these terms in a way that affects you, we will say so on the site or by email before the change
          applies. Anything you have already paid for keeps the terms it was sold with.
        </p>
      </section>
    </LegalPage>
  );
}
