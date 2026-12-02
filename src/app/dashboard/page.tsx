import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LedgerDashboardClient } from "@/components/LedgerDashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0D0F12] flex items-center justify-center text-xs font-mono text-[#6B7280]">
          Loading ledger...
        </div>
      }
    >
      <LedgerDashboardClient user={user} />
    </Suspense>
  );
}
