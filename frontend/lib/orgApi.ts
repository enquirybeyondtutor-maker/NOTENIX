import { api } from "@/lib/api";

// Institutes (backend routers/org.py). An institute is a tutoring company running Notenix under
// its own name. Its admins use /institute; Notenix platform admins (the super-admin over every
// institute) use /admin/institutes and can open any institute's console with ?org_id=.

export type OrgRole = "student" | "teacher" | "admin";

export type OrgUser = {
  id: number; login: string; full_name: string; role: OrgRole; is_active: boolean;
  parent_email: string | null; notify_email: string | null; last_active: string | null; created_at: string | null;
};

export type OrgSettings = {
  id: number; slug: string; name: string; logo_url: string | null; brand_color: string | null;
  support_email: string | null; login_domain: string; country: string | null; plan: string | null;
  max_students: number | null; is_active: boolean; monthly_fee: number | null; fee_currency: string | null;
  library_courses: { key: string; name: string }[];
  pdf_upload: boolean;
  /** Notenix for Schools: "school" has classes and year groups (when switched on) */
  kind?: "institute" | "school";
  is_school?: boolean;
  /** schools: "cbse" (India) or null (general) */
  curriculum?: string | null;
};

export type OrgOverview = {
  students: number; teachers: number; admins: number; max_students: number | null;
  students_active_this_week: number; tests: number; tests_completed_30_days: number;
  awaiting_marking: number; notes_and_homework: number;
};

export type OrgTest = {
  id: number; title: string; subject: string; level: string; kind: string; mode: string; owner: string;
  num_questions: number; assigned: number; completed: number; created_at: string | null;
};

export type Usage = {
  students: number; teachers: number; admins: number; active_students_7d: number; tests: number;
  tests_completed_30d: number; awaiting_marking: number; last_active: string | null;
};

export type PlatformOrg = OrgSettings & Usage & {
  created_at: string | null; is_home: boolean;
  /** Notenix (direct): Notenix's own customers, reported apart from Beyond Tutors; not editable */
  is_virtual: boolean;
  /** money collected on Notenix from this institute's people (payments, board passes) */
  collected_30d: Record<string, number>; collected_all: Record<string, number>;
};

export type PlatformSummary = {
  institutes: number; active_institutes: number; paying_institutes: number;
  /** last 30 days: institute fees + money collected from their people */
  monthly_revenue: Record<string, number>;
  fees_per_month: Record<string, number>; collected_30d: Record<string, number>; collected_all: Record<string, number>;
  students: number; teachers: number; active_students_7d: number; tests: number;
  tests_completed_30d: number; awaiting_marking: number; beyond_tutors: Usage;
};

/** ?org_id= for the super-admin looking at someone else's institute; nothing for its own admins. */
const scope = (orgId?: number | null) => (orgId ? { params: { org_id: orgId } } : {});

export const orgAPI = {
  me: (orgId?: number | null) => api.get<OrgSettings & { students_used: number }>("/org/me", scope(orgId)),
  update: (data: Partial<{ name: string; logo: string; brand_color: string; support_email: string }>, orgId?: number | null) =>
    api.put<OrgSettings & { students_used: number }>("/org/me", data, scope(orgId)),
  overview: (orgId?: number | null) => api.get<OrgOverview>("/org/overview", scope(orgId)),
  users: (orgId?: number | null) => api.get<OrgUser[]>("/org/users", scope(orgId)),
  addUser: (data: { full_name: string; role: OrgRole; login?: string; parent_email?: string; notify_email?: string }, orgId?: number | null) =>
    api.post<{ user: OrgUser; password: string }>("/org/users", data, scope(orgId)),
  bulk: (csv: string, orgId?: number | null) =>
    api.post<{ created: (OrgUser & { password: string })[]; errors: { row: number; full_name: string; error: string }[] }>(
      "/org/users/bulk", { csv }, scope(orgId)),
  resetPassword: (id: number, orgId?: number | null) =>
    api.post<{ user: OrgUser; password: string }>(`/org/users/${id}/reset-password`, {}, scope(orgId)),
  setActive: (id: number, active: boolean, orgId?: number | null) => api.put<OrgUser>(`/org/users/${id}/active`, { active }, scope(orgId)),
  setRole: (id: number, role: OrgRole, orgId?: number | null) => api.put<OrgUser>(`/org/users/${id}/role`, { role }, scope(orgId)),
  tests: (orgId?: number | null) => api.get<OrgTest[]>("/org/tests", scope(orgId)),
};

export const platformAPI = {
  summary: () => api.get<PlatformSummary>("/platform/summary"),
  orgs: () => api.get<PlatformOrg[]>("/platform/orgs"),
  create: (data: {
    name: string; slug: string; country?: string; plan: string; max_students?: number | null;
    library_courses: string[]; support_email?: string; monthly_fee?: number | null; fee_currency?: string; admin_name: string;
    kind?: "institute" | "school"; curriculum?: string;
  }) => api.post<{ org: OrgSettings; admin: OrgUser; password: string }>("/platform/orgs", data),
  update: (id: number, data: Partial<{
    name: string; country: string; plan: string; max_students: number; clear_max_students: boolean;
    library_courses: string[]; is_active: boolean; monthly_fee: number; fee_currency: string; pdf_upload: boolean;
    curriculum: string;
  }>) => api.put<OrgSettings>(`/platform/orgs/${id}`, data),
  /** New address <slug>.notenix.com; every login ID moves with it. */
  rename: (id: number, slug: string) =>
    api.post<{ org: OrgSettings; old_slug: string; renamed: number }>(`/platform/orgs/${id}/rename`, { slug }),
  /** Permanent. confirm = the institute's short name. */
  remove: (id: number, confirm: string) =>
    api.delete<{ deleted: string; people: number; tests: number }>(`/platform/orgs/${id}`, { params: { confirm } }),
};

export const PLANS = ["pilot", "starter", "growth", "academy"] as const;

/** "USD 477 · GBP 99" */
export function moneyLine(m: Record<string, number>): string {
  const parts = Object.entries(m).map(([c, v]) => `${c} ${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
  return parts.length ? parts.join(" · ") : "0";
}
