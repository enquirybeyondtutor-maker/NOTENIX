import { api } from "@/lib/api";

// Notenix for Schools (backend routers/school.py). A school is an institute with classes and year
// groups. Shown only when the signed-in person's org has is_school (SCHOOLS_ENABLED on the server).

export type ClassRow = {
  id: number; name: string; year_group: string | null; subject: string | null; is_archived: boolean;
  created_at: string | null; teachers: { id: number; full_name: string }[]; students: number;
};

export type RosterRow = {
  id: number; login: string; full_name: string; is_active: boolean; last_active: string | null;
  assigned: number; completed: number; avg_score: number | null;
};

export type WorkRow = {
  test_id: number; title: string; topic: string; subject: string; due_at: string | null; set_at: string | null;
  assigned: number; completed: number; avg_score: number | null;
};

export type ClassDetail = ClassRow & {
  is_admin: boolean; roster: RosterRow[]; work: WorkRow[];
  weakest_topics: { topic: string; avg_score: number; tests: number }[];
};

export type Person = { id: number; full_name: string; login: string; role: "student" | "teacher" | "admin"; classes: string[] };

export type SchoolOverview = {
  school: string; students: number; teachers: number; admins: number; classes: number; students_without_class: number;
  year_groups: { year_group: string; classes: number; students: number; work_set: number; completed: number;
    completion: number | null; avg_score: number | null }[];
};

export type ImportResult = {
  created: { id: number; full_name: string; login: string; role: string; password: string; class: string | null }[];
  errors: { row: number; full_name: string; error: string }[];
  new_classes: string[];
};

export const schoolAPI = {
  classes: (includeArchived = false) =>
    api.get<{ is_admin: boolean; school: string; classes: ClassRow[] }>("/school/classes", { params: { include_archived: includeArchived } }),
  create: (data: { name: string; year_group?: string; subject?: string; teacher_ids: number[] }) =>
    api.post<ClassRow>("/school/classes", data),
  update: (id: number, data: Partial<{ name: string; year_group: string; subject: string; is_archived: boolean }>) =>
    api.put<ClassRow>(`/school/classes/${id}`, data),
  members: (id: number, data: { add?: number[]; remove?: number[] }) =>
    api.put<ClassRow & { added: number; removed: number }>(`/school/classes/${id}/members`, data),
  detail: (id: number | string) => api.get<ClassDetail>(`/school/classes/${id}`),
  assign: (id: number, test_id: number, due_at?: string | null) =>
    api.post<{ assigned: number; already_had_it: number; class: string; test: string }>(
      `/school/classes/${id}/assign`, { test_id, due_at: due_at || null }),
  people: () => api.get<Person[]>("/school/people"),
  overview: () => api.get<SchoolOverview>("/school/overview"),
  import: (csv: string) => api.post<ImportResult>("/school/import", { csv }),
};

export const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);

export const errText = (e: any, fallback: string) => e?.response?.data?.detail || fallback;

/** How a school names its year groups and teaching groups. CBSE (India): "Class 10", section "10-A". */
export type SchoolTerms = {
  year: string; years: string; yearExample: string; group: string; groups: string; groupExample: string;
  sample: string;
};

export function schoolTerms(curriculum?: string | null): SchoolTerms {
  if (curriculum === "cbse") {
    return {
      year: "Class", years: "Classes", yearExample: "Class 10", group: "Section", groups: "Sections",
      groupExample: "10-A Science",
      sample: "full_name,role,year_group,class,subject,parent_email\nMeera Iyer,teacher,Class 10,10-A Science,Science,\nRavi Kumar,student,Class 10,10-A Science,Science,parent@example.com",
    };
  }
  return {
    year: "Year group", years: "Year groups", yearExample: "Year 10", group: "Class", groups: "Classes",
    groupExample: "10B Physics",
    sample: "full_name,role,year_group,class,subject,parent_email\nTom Teach,teacher,Year 10,10B Physics,Physics,\nAmy Jones,student,Year 10,10B Physics,Physics,parent@example.com",
  };
}
