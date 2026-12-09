// An institute's own address: <slug>.notenix.com (e.g. elaratuition.notenix.com), or
// <slug>.localhost when testing. Same app, backend and accounts as notenix.com; middleware.ts sends
// its front page to the sign-in, and the sign-in page wears that institute's name, logo and colour.
// Each address must also be added as a domain on the Vercel project (see DEPLOY.md).

// Never institutes: Notenix's own addresses (keep in step with RESERVED_SLUGS in backend/services/orgs.py).
const NOT_INSTITUTES = new Set([
  "www", "schools", "api", "app", "admin", "mail", "email", "support", "help", "notenix", "beyond-tutors",
  "beyondtutors", "platform", "status", "staging", "dev", "test",
]);

/** The institute's short name if this host is an institute address, else null. */
export function instituteSlugFromHost(host: string | null | undefined): string | null {
  const m = (host || "").toLowerCase().split(":")[0].match(/^([a-z0-9-]{3,32})\.(?:notenix\.com|localhost)$/);
  return m && !NOT_INSTITUTES.has(m[1]) ? m[1] : null;
}
