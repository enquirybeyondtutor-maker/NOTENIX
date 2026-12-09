"use client";
import { useEffect, useState } from "react";
import { getUser } from "@/lib/api";
import { Logo } from "./Logo";

type Org = { name: string; logo_url: string | null; brand_color: string | null };

/** The signed-in user's institute logo (or name), else the Notenix logo. For screens that
 *  have their own header instead of the Navbar, e.g. the exam screen. */
export function BrandLogo({ href = "/" }: { href?: string | null }) {
  const [org, setOrg] = useState<Org | null>(null);
  useEffect(() => setOrg(getUser()?.org || null), []);
  if (!org) return <Logo href={href} />;
  return org.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={org.logo_url} alt={org.name} className="h-10 w-auto max-w-[160px] object-contain" />
  ) : (
    <span className="max-w-[170px] truncate text-lg font-bold tracking-tight" style={{ color: org.brand_color || undefined }}>{org.name}</span>
  );
}
