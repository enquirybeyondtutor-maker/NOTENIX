import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Sign in · Notenix for Schools" },
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
