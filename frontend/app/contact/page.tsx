import type { Metadata } from "next";
import { Mail, Phone, MapPin } from "lucide-react";
import { SITE } from "@/lib/site";
import LegalPage from "@/components/LegalPage";
import { legalEntity } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Contact Notenix: email, phone and our registered business address in Patna, India.",
  alternates: { canonical: `${SITE}/contact` },
};

export default function ContactPage() {
  const a = "font-medium text-brand-600 hover:underline";
  const rows = [
    { icon: Mail, label: "Email", value: <a href={`mailto:${legalEntity.email}`} className={a}>{legalEntity.email}</a> },
    { icon: Phone, label: "Phone", value: <a href={legalEntity.phoneHref} className={a}>{legalEntity.phone}</a> },
    { icon: MapPin, label: "Registered address", value: <span>{legalEntity.operator}, {legalEntity.address}</span> },
  ];
  return (
    <LegalPage
      eyebrow="Contact"
      title="Contact us"
      updated="15 December 2026"
      intro="Questions about a course, a payment, a refund or your account? Get in touch and a member of our team will help."
    >
      <section className="card divide-y divide-line p-0">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-start gap-4 p-5">
            <Icon size={20} className="mt-0.5 shrink-0 text-brand-600" />
            <div>
              <p className="text-sm font-semibold text-ink">{label}</p>
              <p className="mt-0.5">{value}</p>
            </div>
          </div>
        ))}
      </section>

      <section>
        <h2>Business details</h2>
        <p>
          Notenix is a unit of {legalEntity.operator}, {legalEntity.description}. Beyond Groups also runs Beyond Tutors.
        </p>
        <p>GSTIN {legalEntity.gstin} · Udyam {legalEntity.udyam}</p>
      </section>
    </LegalPage>
  );
}
