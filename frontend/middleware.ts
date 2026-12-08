import { NextResponse, type NextRequest } from "next/server";
import { isSchoolsHost } from "@/lib/schoolsSite";

// schools.notenix.com is Notenix for Schools: the same app and accounts as notenix.com, but only the
// pages a school uses are reachable there. Its home page is /schools and its sign-in is
// /schools/login; anything else (SAT, KS3, pricing, tutor requests…) goes back to its home page.
// Requests on notenix.com pass straight through.

// Paths allowed on the schools address (each also covers everything under it).
const SCHOOL_PATHS = [
  "/school",                      // classes (teachers, school admins)
  "/teacher", "/marking",         // tests, homework, notes, reports, marking
  "/institute",                   // the school's console (people, branding)
  "/dashboard", "/tests", "/homework", "/notes", "/progress", "/practice", "/join",  // students
  "/settings", "/reset-password",
  "/privacy", "/terms",
];

const allowed = (path: string) => SCHOOL_PATHS.some((p) => path === p || path.startsWith(p + "/"));

const ROBOTS = "User-agent: *\nAllow: /$\nDisallow: /\n";   // only the front page belongs in search

export function middleware(req: NextRequest) {
  if (!isSchoolsHost(req.headers.get("host"))) return NextResponse.next();
  const { pathname } = req.nextUrl;

  if (pathname === "/") return NextResponse.rewrite(new URL("/schools", req.url));
  if (pathname === "/login") return NextResponse.rewrite(new URL("/schools/login", req.url));
  if (pathname === "/robots.txt") return new NextResponse(ROBOTS, { headers: { "content-type": "text/plain" } });
  if (allowed(pathname)) return NextResponse.next();

  const home = req.nextUrl.clone();
  home.pathname = "/";
  home.search = "";
  return NextResponse.redirect(home);
}

export const config = {
  // Not for the API proxy, Next's own files or static files (anything with a dot: icons, images…),
  // except robots.txt, which the schools address answers itself.
  matcher: ["/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)", "/robots.txt"],
};
