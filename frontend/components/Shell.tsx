"use client";
import { useEffect } from "react";
import NotifyEmailPrompt from "@/components/NotifyEmailPrompt";
import { usePathname } from "next/navigation";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { SchoolsHeader, SchoolsFooter } from "./SchoolsSite";

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";

  // The free Render API sleeps when idle. Wake it the moment anyone opens the site, so it's
  // usually up by the time they sign in or open a test. Fire-and-forget, once per tab.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("notenix_warm")) return;
      sessionStorage.setItem("notenix_warm", "1");
    } catch {}
    fetch("/api/ping", { cache: "no-store" }).catch(() => {});
  }, []);
  const isAuthPage = pathname === "/login" || pathname === "/register" || pathname === "/verify-email" || pathname === "/reset-password" || pathname === "/ks3/trial" || pathname === "/middle-school/trial" || pathname === "/ontario/trial" || pathname === "/gcse/trial";

  // App surfaces get the nav but not the marketing footer.
  const isAppSurface =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/board-prep") ||
    pathname.startsWith("/tests") ||
    pathname.startsWith("/homework") ||
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/quiz") ||
    pathname.startsWith("/progress") ||
    pathname.startsWith("/practice") ||
    pathname.startsWith("/marking") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/requests") ||
    pathname.startsWith("/pay") ||
    pathname.startsWith("/leaderboard") ||
    pathname.startsWith("/notes") ||
    pathname.startsWith("/institute") ||
    pathname === "/school" || pathname.startsWith("/school/");

  return (
    <>
      {/* On schools.notenix.com public pages wear the schools header and footer instead. */}
      <div className={isAppSurface ? undefined : "main-site-only"}><Navbar /></div>
      {!isAuthPage && !isAppSurface && <SchoolsHeader />}
      <main className={isAuthPage ? "min-h-screen" : "min-h-screen pt-16 print:min-h-0 print:pt-0"}>{children}</main>
      {(isAppSurface || pathname.startsWith("/notes") || pathname.startsWith("/help")) && <NotifyEmailPrompt />}
      {!isAuthPage && !isAppSurface && <div className="main-site-only"><Footer /></div>}
      {!isAuthPage && !isAppSurface && <SchoolsFooter />}
    </>
  );
}
