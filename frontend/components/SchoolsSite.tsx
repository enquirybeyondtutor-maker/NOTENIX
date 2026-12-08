"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { School } from "lucide-react";
import { getUser } from "@/lib/api";
import { Button } from "./ui/Button";

// Header and footer of schools.notenix.com. Always rendered on public pages but only visible on
// the schools address (globals.css .schools-site-only), so notenix.com never shows them.

export function SchoolsMark() {
  return (
    <Link href="/" className="flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><School size={17} /></span>
      <span className="leading-tight">
        <span className="block text-sm font-bold text-ink">Notenix</span>
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-brand-600">for Schools</span>
      </span>
    </Link>
  );
}

export function SchoolsHeader() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(!!getUser()), []);
  return (
    <div className="schools-site-only print:hidden">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <SchoolsMark />
          <nav className="flex items-center gap-2">
            <a href="/#features" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:block">Features</a>
            <a href="/#cbse" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:block">CBSE</a>
            <a href="/#how" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:block">How it works</a>
            {signedIn
              ? <Button href="/school" size="sm">My classes</Button>
              : <Button href="/login" size="sm">School sign in</Button>}
          </nav>
        </div>
      </header>
    </div>
  );
}

export function SchoolsFooter() {
  return (
    <div className="schools-site-only">
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <SchoolsMark />
          <div className="flex flex-wrap gap-5">
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <a href="mailto:support@notenix.com?subject=Notenix%20for%20Schools" className="hover:text-ink">Contact</a>
          </div>
          <span className="text-xs text-ink-subtle">© {new Date().getFullYear()} Notenix · A unit of Beyond Groups</span>
        </div>
      </footer>
    </div>
  );
}
