import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import LegalPage from "@/components/LegalPage";
import { legalEntity, operatorLine } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Cancellation & Refund Policy",
  description:
    "How Notenix plans, Ask a Tutor and tutor-marked tests can be cancelled and refunded: free trials, a full refund within 7 days of paying, and refunds paid within 5–7 working days.",
  alternates: { canonical: `${SITE}/refunds` },
};

// The 7-day full-refund window is the rule the old Pro pass had, now applied to every paid plan.
// Keep in step with /terms and with what the team actually does when a parent asks.
export default function RefundsPage() {
  const a = "text-brand-600 hover:underline";
  return (
    <LegalPage
      title="Cancellation and refunds"
      updated="15 December 2026"
      intro={`Notenix is operated by ${operatorLine}. Every Notenix plan is a one-off payment for a fixed period. Nothing renews automatically, so there is no subscription to cancel: a plan simply ends at the end of its period unless you choose to pay again.`}
    >
      <section>
        <h2>Free trials</h2>
        <p>
          KS3, Ask a Tutor and some other plans start with a free trial. No payment is taken for a trial, so there is
          nothing to cancel or refund. If you don&apos;t pay at the end of the trial, it simply stops.
        </p>
      </section>

      <section>
        <h2>Course plans, KS3 and Ask a Tutor</h2>
        <ul>
          <li>If we have not switched your access on yet, you can cancel and we will refund your payment in full.</li>
          <li>If you are not happy within 7 days of paying, email us and we will refund the payment in full.</li>
          <li>After 7 days, your plan runs until the end of the period you paid for and is not refunded.</li>
          <li>For plans paid one month at a time, each month&apos;s payment is covered by these same rules.</li>
        </ul>
      </section>

      <section>
        <h2>Mock series (11+ and TMUA mocks)</h2>
        <ul>
          <li>You get a full refund if you cancel before Mock 1 opens, or within 48 hours of enrolling if you haven&apos;t started a mock.</li>
          <li>After that, the series is not refunded.</li>
        </ul>
      </section>

      <section>
        <h2>Tutor-marked tests</h2>
        <ul>
          <li>The price of a tutor-marked test, or the fact that it is free, is shown before you send the request.</li>
          <li>For a paid request, you get a full refund if you cancel before you start the test, or if we cannot assign or mark it.</li>
        </ul>
      </section>

      <section>
        <h2>If something goes wrong on our side</h2>
        <p>
          If a feature you paid for doesn&apos;t work because of a problem on our side and we can&apos;t fix it
          within a reasonable time, we will extend your access or refund you, whichever you prefer.
        </p>
      </section>

      <section>
        <h2>How to ask for a refund</h2>
        <p>
          Email <a href="mailto:support@notenix.com" className={a}>support@notenix.com</a> or call us on{" "}
          <a href={legalEntity.phoneHref} className={a}>{legalEntity.phone}</a> with the student&apos;s name,
          the email used on Notenix and your payment reference (it starts with NX-) or the date of payment. We confirm
          the amount within 2 working days.
        </p>
      </section>

      <section>
        <h2>How and when refunds are paid</h2>
        <ul>
          <li>Approved refunds are paid back to the original payment method (card, UPI or bank account) within 5–7 working days.</li>
          <li>Your bank or card issuer may take a few more days to show the refund in your account.</li>
          <li>Payments made from outside India are refunded in the currency in which they were charged. Exchange-rate differences and fees charged by your own bank are outside our control.</li>
        </ul>
      </section>

      <section>
        <h2>More information</h2>
        <p>
          This policy forms part of our <Link href="/terms" className={a}>terms of use</Link>. See also our{" "}
          <Link href="/shipping" className={a}>shipping and delivery policy</Link> and{" "}
          <Link href="/contact" className={a}>contact details</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
