import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import LegalPage from "@/components/LegalPage";
import { legalEntity, operatorLine } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Shipping & Delivery Policy",
  description:
    "Notenix is an online practice-test service. Nothing is shipped: access is switched on in your Notenix account within 24 hours of payment.",
  alternates: { canonical: `${SITE}/shipping` },
};

export default function ShippingPage() {
  const a = "text-brand-600 hover:underline";
  return (
    <LegalPage
      title="Shipping and delivery"
      updated="15 December 2026"
      intro={`Notenix, operated by ${operatorLine}, is an online service. We don't sell or ship physical products: everything you buy is delivered online, in your Notenix account.`}
    >
      <section>
        <h2>What we deliver</h2>
        <ul>
          <li>Access to online practice tests, topic drills, revision notes and progress reports for the course and period you pay for.</li>
          <li>Tutor-marked tests and written feedback, shown in your account once a tutor has marked them.</li>
          <li>Ask a Tutor answers, shown in your account and sent by email.</li>
          <li>Progress reports for parents, sent by email.</li>
        </ul>
      </section>

      <section>
        <h2>When you get access</h2>
        <ul>
          <li>Your plan is switched on in your Notenix account within 24 hours of your payment reaching us, and usually much sooner. We email you when it is ready.</li>
          <li>If you don&apos;t have an account yet, we create one and email you the sign-in details.</li>
          <li>Mock series open on the dates shown on the course page; your account gets each mock as it opens.</li>
          <li>Tutor-marked tests and Ask a Tutor answers appear in your account once a tutor has marked or answered them, and we email you when they do.</li>
        </ul>
      </section>

      <section>
        <h2>Where we deliver</h2>
        <p>
          Notenix works for students in India and worldwide. All you need is a phone, tablet or computer with an internet
          connection and a web browser.
        </p>
      </section>

      <section>
        <h2>Shipping</h2>
        <p>No physical goods are shipped, so there are no shipping charges and no delivery address is needed.</p>
      </section>

      <section>
        <h2>If access doesn&apos;t arrive</h2>
        <p>
          If you have paid and your plan isn&apos;t switched on within 24 hours, email{" "}
          <a href="mailto:support@notenix.com" className={a}>support@notenix.com</a> or call us on{" "}
          <a href={legalEntity.phoneHref} className={a}>{legalEntity.phone}</a> with your payment reference. If we
          can&apos;t deliver what you paid for, we refund you as set out in our{" "}
          <Link href="/refunds" className={a}>cancellation and refund policy</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
