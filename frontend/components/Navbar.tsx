"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { ChevronDown, Menu, X, LayoutDashboard, ClipboardList, LineChart, Users, FilePlus2, LogOut, Trophy, Shield, PenLine, CheckSquare, BookOpen, NotebookText, UserCog, FileBarChart, Inbox, LifeBuoy, GraduationCap, Building2, School, type LucideIcon } from "lucide-react";
import { getUser, logout, authAPI } from "@/lib/api";
import { Logo } from "./ui/Logo";
import { Button } from "./ui/Button";
import { cn } from "@/lib/utils";
import { useInbox } from "@/lib/inbox";

type NavItem = { href: string; label: string; icon?: LucideIcon; children?: { href: string; label: string }[] };

const STUDENT_LINKS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tests", label: "My Tests", icon: ClipboardList },
  { href: "/homework", label: "Homework", icon: BookOpen },
  { href: "/notes", label: "Notes", icon: NotebookText },
  { href: "/requests", label: "Requests", icon: Inbox },
  { href: "/progress", label: "Progress", icon: LineChart },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

const TEACHER_LINKS: NavItem[] = [
  { href: "/teacher", label: "Overview", icon: LayoutDashboard },
  { href: "/teacher/tests", label: "Tests", icon: ClipboardList },
  { href: "/teacher/homework", label: "Homework", icon: BookOpen },
  { href: "/teacher/notes", label: "Notes", icon: NotebookText },
  { href: "/teacher/tests/new", label: "Create", icon: FilePlus2 },
  { href: "/teacher/students", label: "Students", icon: Users },
  { href: "/teacher/reports", label: "Reports", icon: FileBarChart },
];

// Every course with a public page is reachable from the menu, grouped by qualification;
// "All courses" opens the full list on the homepage (/#exams).
const PUBLIC_LINKS: NavItem[] = [
  { href: "/#exams", label: "All courses" },
  {
    href: "/sat", label: "SAT & AP",
    children: [
      { href: "/sat", label: "SAT" },
      { href: "/ap-calc-ab", label: "AP Calculus AB" },
    ],
  },
  {
    href: "/gcse-maths", label: "GCSE & IGCSE",
    children: [
      { href: "/gcse-maths", label: "GCSE Maths" },
      { href: "/gcse-biology", label: "GCSE Biology" },
      { href: "/gcse-chemistry", label: "GCSE Chemistry" },
      { href: "/gcse-physics", label: "GCSE Physics" },
      { href: "/igcse", label: "IGCSE" },
      { href: "/igcse-maths", label: "IGCSE Maths" },
    ],
  },
  {
    // No A-Level engine yet: the Maths page plus a tutor-marked mock on request.
    href: "/a-level-maths", label: "A-Level",
    children: [
      { href: "/a-level-maths", label: "A-Level Maths" },
      { href: "/request?exam=A-Level", label: "Request an A-Level mock" },
    ],
  },
  {
    // UK university admissions tests.
    href: "/tmua", label: "Admissions tests",
    children: [
      { href: "/tmua", label: "TMUA" },
      { href: "/esat", label: "ESAT" },
      { href: "/tara", label: "TARA" },
    ],
  },
  {
    href: "/hsc", label: "Australia & NZ",
    children: [
      { href: "/hsc", label: "HSC (NSW)" },
      { href: "/vce", label: "VCE (Victoria)" },
      { href: "/qce", label: "QCE (Queensland)" },
      { href: "/wace", label: "WACE (Western Australia)" },
      { href: "/ncea", label: "NCEA (New Zealand)" },
    ],
  },
  {
    href: "/ks3", label: "Schools",
    children: [
      { href: "/ks3", label: "KS3 (Years 7 to 9)" },
      { href: "/middle-school", label: "Middle School (US)" },
      { href: "/ontario", label: "Ontario (Canada)" },
    ],
  },
  { href: "/request", label: "Request a test" },
  { href: "/pricing", label: "Pricing" },
];

export default function Navbar() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<any | null>(null);

  useEffect(() => {
    const cached = getUser();
    setUser(cached);
    // Only refresh from server when we actually have a session token.
    const hasToken = typeof window !== "undefined" && !!localStorage.getItem("notenix_token");
    if (!hasToken) return;
    authAPI
      .me()
      .then(({ data }) => {
        setUser(data);
        try {
          localStorage.setItem("notenix_user", JSON.stringify(data));
        } catch {}
      })
      .catch(() => {});
  }, [pathname]);

  // Students: count badges for homework to hand in, new class notes and tests to sit.
  const student = !!user && user.role !== "teacher" && user.role !== "admin";
  const inbox = useInbox(student, pathname);
  const badge = (href: string) =>
    !inbox ? 0 : href === "/homework" ? inbox.counts.homework : href === "/notes" ? inbox.counts.notes : href === "/tests" ? inbox.counts.tests : 0;
  const totalBadge = inbox ? inbox.counts.homework + inbox.counts.notes + inbox.counts.tests : 0;

  useEffect(() => setOpen(false), [pathname]);

  if (pathname === "/login" || pathname === "/register" || pathname === "/verify-email" || pathname === "/reset-password" || pathname === "/ks3/trial" || pathname === "/middle-school/trial" || pathname === "/ontario/trial" || pathname === "/gcse/trial") return null;

  const isAuthed = !!user;
  const isTeacher = user?.role === "teacher" || user?.role === "admin";
  let links = !isAuthed ? PUBLIC_LINKS : isTeacher ? [...TEACHER_LINKS] : [...STUDENT_LINKS];
  if (isAuthed && isTeacher && user?.can_mark) {
    links = [...links, { href: "/marking", label: "Marking", icon: CheckSquare }];
  }
  if (isAuthed && !isTeacher && user?.can_write_practice) {
    // insert Practice right after My Tests
    links = [...STUDENT_LINKS.slice(0, 2), { href: "/practice", label: "Practice", icon: PenLine }, ...STUDENT_LINKS.slice(2)];
  }
  if (isAuthed && !isTeacher && user?.board_pass) {
    links = [...links.slice(0, 1), { href: "/board-prep", label: "Board prep", icon: GraduationCap }, ...links.slice(1)];
  }
  if (isAuthed && !isTeacher && user?.sat) {
    links = [...links.slice(0, 1), { href: "/sat/practice", label: "SAT", icon: GraduationCap }, ...links.slice(1)];
  }
  if (isAuthed && !isTeacher && (user?.ks3_year || user?.help_plan)) {
    links = [...links.slice(0, 3), { href: "/help", label: user?.ks3_year ? "Homework help" : "Ask a tutor", icon: LifeBuoy }, ...links.slice(3)];
  }
  // An institute's people (user.org set) use Notenix under that institute's name: Beyond Tutors'
  // own services (test requests, tutor help desk) aren't part of it.
  const org = isAuthed ? user?.org : null;
  if (org) {
    links = links.filter((l) => l.href !== "/requests");
  }
  // Schools: the Notenix-wide leaderboard isn't part of a school (schools.notenix.com blocks it).
  if (org?.is_school) {
    links = links.filter((l) => l.href !== "/leaderboard");
  }
  if (isAuthed && isTeacher && !org) {
    links = [...links, { href: "/teacher/help", label: "Help", icon: LifeBuoy }];
  }
  // Notenix for Schools: teachers and admins of a school get their classes.
  if (isAuthed && isTeacher && org?.is_school) {
    links = [...links, { href: "/school", label: org.curriculum === "cbse" ? "Sections" : "Classes", icon: School }];
  }
  if (isAuthed && org && user?.is_org_admin) {
    links = [...links, { href: "/institute", label: "Institute", icon: Building2 }];
  }
  if (isAuthed && user?.is_admin) {
    links = [...links, { href: "/admin/requests", label: "Requests", icon: Inbox },
      ...(user?.is_super_admin ? [{ href: "/admin/institutes", label: "Institutes", icon: Building2 }] : []),
      { href: "/admin", label: "Admin", icon: Shield }];
  }

  // The public menu is long: show it in full only from 1280px wide (xl); signed-in menus from 1024px (lg).
  const wide = isAuthed ? "lg" : "xl";

  return (
    <header className="print:hidden fixed inset-x-0 top-0 z-50 border-b border-line bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-8">
          {org ? <OrgLogo org={org} /> : <Logo />}
          <nav className={`hidden items-center gap-1 ${wide === "xl" ? "xl:flex" : "lg:flex"}`}>
            {links.map(({ href, label, children }) => {
              if (children) return <NavMenu key={label} label={label} items={children} pathname={pathname} />;
              const active = pathname === href || (href !== "/" && href !== "/admin" && !href.includes("#") && pathname.startsWith(href));
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:bg-slate-100 hover:text-ink"
                  )}
                >
                  {label}
                  {badge(href) > 0 && <Count n={badge(href)} />}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {isAuthed ? (
            <div className={`hidden items-center gap-3 ${wide === "xl" ? "xl:flex" : "lg:flex"}`}>
              <Link href="/settings" title="Account settings"
                className="flex items-center gap-2.5 rounded-lg border border-line py-1.5 pl-1.5 pr-3 transition-colors hover:bg-slate-50">
                <span className="grid h-7 w-7 place-items-center rounded-md bg-brand-600 text-xs font-semibold text-white">
                  {(user.full_name?.[0] || "U").toUpperCase()}
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-ink">{user.full_name?.split(" ")[0] || "Account"}</div>
                  <div className="text-[10px] uppercase tracking-wide text-ink-subtle">{user.role || "student"}</div>
                </div>
              </Link>
              <button
                onClick={logout}
                className="grid h-9 w-9 place-items-center rounded-lg text-ink-subtle transition-colors hover:bg-slate-100 hover:text-ink"
                title="Sign out"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <div className={`hidden items-center gap-2 ${wide === "xl" ? "xl:flex" : "lg:flex"}`}>
              <Button href="/login" size="sm">Sign in</Button>
            </div>
          )}

          <button
            className={`relative grid h-9 w-9 place-items-center rounded-lg text-ink-muted hover:bg-slate-100 ${wide === "xl" ? "xl:hidden" : "lg:hidden"}`}
            onClick={() => setOpen(!open)}
            aria-label={totalBadge > 0 ? `Menu, ${totalBadge} things from your tutor` : "Menu"}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
            {!open && totalBadge > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-brand-600 ring-2 ring-white" />}
          </button>
        </div>
      </div>

      {open && (
        <div className={`border-t border-line bg-white px-4 py-3 ${wide === "xl" ? "xl:hidden" : "lg:hidden"}`}>
          <nav className="space-y-1">
            {links.map(({ href, label, children }) => children ? (
              <div key={label}>
                <div className="px-3 pb-1 pt-2.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">{label}</div>
                {children.map((c) => (
                  <Link key={c.href} href={c.href}
                    className="block rounded-lg py-2 pl-6 pr-3 text-sm font-medium text-ink-muted hover:bg-slate-100 hover:text-ink">
                    {c.label}
                  </Link>
                ))}
              </div>
            ) : (
              <Link
                key={href}
                href={href}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-slate-100 hover:text-ink"
              >
                {label}
                {badge(href) > 0 && <Count n={badge(href)} />}
              </Link>
            ))}
          </nav>
          <div className="mt-3 border-t border-line pt-3">
            {isAuthed ? (
              <>
                <Link
                  href="/settings"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-slate-100 hover:text-ink"
                >
                  <UserCog size={16} /> Account settings
                </Link>
                <button
                  onClick={logout}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <LogOut size={16} /> Sign out
                </button>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <Button href="/login">Sign in</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/** A top-bar item that opens a small menu (hover or click; closes on route change, Escape or click outside). */
function NavMenu({ label, items, pathname }: { label: string; items: { href: string; label: string }[]; pathname: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = items.some((i) => !i.href.includes("?") && (pathname === i.href || pathname.startsWith(i.href + "/")));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onClick={() => setOpen(true)}   // hover already opens it; a click (or tap) must not toggle it shut
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "flex items-center gap-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          active ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:bg-slate-100 hover:text-ink"
        )}
      >
        {label} <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 pt-1">
          <div role="menu" className="w-56 rounded-xl border border-line bg-white p-1.5 shadow-lg">
            {items.map((i) => (
              <Link key={i.href} href={i.href} role="menuitem"
                className={cn(
                  "block rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  pathname === i.href ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:bg-slate-100 hover:text-ink"
                )}>
                {i.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold leading-none text-white">
      {n > 9 ? "9+" : n}
    </span>
  );
}

/** An institute's own logo (or its name) in place of Notenix's, with a quiet "on Notenix". */
function OrgLogo({ org }: { org: { name: string; logo_url: string | null; brand_color: string | null } }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2" aria-label={org.name}>
      {org.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.logo_url} alt={org.name} className="h-10 w-auto max-w-[160px] object-contain" />
      ) : (
        <span className="max-w-[170px] truncate whitespace-nowrap text-lg font-bold tracking-tight" title={org.name}
          style={{ color: org.brand_color || undefined }}>{org.name}</span>
      )}
      <span className="hidden whitespace-nowrap text-[11px] font-medium text-ink-subtle xl:inline">on Notenix</span>
    </Link>
  );
}
