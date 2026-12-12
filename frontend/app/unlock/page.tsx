"use client";
import { useEffect, useState } from "react";
import { paymentsAPI } from "@/lib/api";
import { useAuthGuard } from "@/lib/guard";
import { PageContainer, Spinner } from "@/components/ui/Page";
import { Button } from "@/components/ui/Button";
import LockedTest, { type UnlockInfo } from "@/components/LockedTest";

// Pay what is still owed (a part-paid plan or locked tests), with the bank details and "I've paid".
export default function UnlockPage() {
  const { ready } = useAuthGuard("student");
  const [info, setInfo] = useState<UnlockInfo | null | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    paymentsAPI.unlock().then((r) => setInfo(r.data?.locked ? r.data : null)).catch(() => setInfo(null));
  }, [ready]);

  if (!ready || info === undefined) return <Spinner label="Loading…" />;
  if (!info)
    return (
      <PageContainer className="max-w-xl py-16 text-center">
        <h1 className="text-xl font-semibold text-ink">Nothing to pay</h1>
        <p className="mt-2 text-sm text-ink-muted">Everything on your account is open.</p>
        <div className="mt-6"><Button href="/dashboard">Back to dashboard</Button></div>
      </PageContainer>
    );
  return <LockedTest info={info} />;
}
