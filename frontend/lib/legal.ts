// The business behind Notenix. Same entity and details as the Beyond Tutors site
// (beyond-tutors-website/src/data/legal.ts); Notenix is a registered unit on the Udyam certificate.
// The full address and phone are shown on /contact and the legal pages; Razorpay's website review asks for them.
export const legalEntity = {
  operator: "Beyond Groups",
  description: "a sole proprietorship registered in India",
  city: "Patna, Bihar, India",
  // Registered business address, as on the GST certificate.
  address:
    "1128, Ram Lakhan Path, Ashok Nagar Road No. 8, near Maa Jagdamba Sweets, beside Apple Garden School, Kankabragh, Patna, Bihar 800020, India",
  gstin: "10PLCPS2093R1ZC",
  udyam: "UDYAM-BR-26-0199070",
  email: "support@notenix.com",
  phone: "+44 7463 581043",
  phoneHref: "tel:+447463581043",
};

export const operatorLine = `${legalEntity.operator}, based in ${legalEntity.city}`;
