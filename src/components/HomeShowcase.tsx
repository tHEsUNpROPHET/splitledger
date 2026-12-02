"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Download,
  Share2,
  Shuffle,
} from "lucide-react";

interface HeroUser {
  id: string;
  email: string;
  name: string;
}

const DEMO_BALANCES = [
  { name: "Wojciech", paid: "€1,240.00", net: "+€631.95", positive: true },
  { name: "Lucas", paid: "€336.50", net: "-€125.08", positive: false },
  { name: "Elena", paid: "€334.00", net: "-€107.09", positive: false },
  { name: "Maya", paid: "€257.60", net: "-€203.98", positive: false },
  { name: "Tomas", paid: "€94.00", net: "-€195.80", positive: false },
];

const DEMO_TRANSFERS = [
  { from: "Maya", to: "Wojciech", amount: "€203.98" },
  { from: "Tomas", to: "Wojciech", amount: "€195.80" },
  { from: "Lucas", to: "Wojciech", amount: "€125.08" },
  { from: "Elena", to: "Wojciech", amount: "€107.09" },
];

export function HomeHeroActions({ initialUser = null }: { initialUser?: HeroUser | null }) {
  const router = useRouter();
  const [user, setUser] = useState<HeroUser | null>(initialUser);
  const [loadingDemo, setLoadingDemo] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchMe = () => {
      fetch("/api/auth/me", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : { user: null }))
        .then((data) => {
          if (active) setUser(data.user ?? null);
        })
        .catch(() => {});
    };

    const onPageShow = () => {
      setLoadingDemo(false);
      fetchMe();
    };

    fetchMe();
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("sl-auth-changed", fetchMe);
    return () => {
      active = false;
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("sl-auth-changed", fetchMe);
    };
  }, []);

  async function launchDemo() {
    setLoadingDemo(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        window.dispatchEvent(new Event("sl-auth-changed"));
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setLoadingDemo(false);
    }
  }

  const isDemo = user?.email === "demo@splitledger.dev";

  return (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      {user ? (
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#1A1002] transition hover:brightness-110"
        >
          {isDemo ? "Return to Demo Groups" : "Open My Groups"}
          <ArrowRight className="h-4 w-4" />
        </Link>
      ) : (
        <button
          type="button"
          onClick={launchDemo}
          disabled={loadingDemo}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#1A1002] transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
        >
          {loadingDemo ? "Loading Demo Workspace..." : "Launch Demo Groups (Lisbon Trip & Shared Flat)"}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}

      {(!user || isDemo) && (
        <Link
          href="/login?mode=register"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#252B35] bg-[#13171D] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#F3F5F8] transition hover:border-[#343C4A] hover:bg-[#191E26]"
        >
          Create Free Account
          <ArrowUpRight className="h-4 w-4 text-amber-400" />
        </Link>
      )}
    </div>
  );
}

export function HomeLedgerSpecimen() {
  return (
    <div className="mt-12 space-y-4">
      {/* Unified Technical Highlights Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-xl border border-[#232830] bg-[#13171D] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
        <div className="p-4 sm:px-5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8B93A1]">
            <Shuffle className="h-3.5 w-3.5 text-amber-400" />
            Debt Engine
          </div>
          <div className="mt-1.5 text-base font-semibold text-[#F3F5F8]">Min-Cash-Flow Graph</div>
        </div>
        <div className="border-l border-[#222831] p-4 sm:px-5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8B93A1]">
            <Calculator className="h-3.5 w-3.5 text-emerald-400" />
            Zero Float Drift
          </div>
          <div className="mt-1.5 text-base font-semibold text-[#F3F5F8]">Integer-Cents Splits</div>
        </div>
        <div className="border-t border-[#222831] lg:border-t-0 lg:border-l p-4 sm:px-5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8B93A1]">
            <Share2 className="h-3.5 w-3.5 text-amber-400" />
            No-Login View
          </div>
          <div className="mt-1.5 text-base font-semibold text-[#F3F5F8]">Shareable Group Link</div>
        </div>
        <div
          className="border-t border-l border-[#222831] lg:border-t-0 p-4 sm:px-5"
          style={{
            background:
              "radial-gradient(circle at 80% 45%, rgba(245, 158, 11, 0.14), rgba(217, 119, 6, 0.04) 55%, transparent 80%)",
          }}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8B93A1]">
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            Audit Ready
          </div>
          <div className="mt-1.5 text-base font-semibold text-[#F3F5F8]">CSV Ledger Export</div>
        </div>
      </div>

      {/* Live Debt Simplification Specimen */}
      <div className="rounded-xl border border-[#232830] bg-[#13171D] p-4 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="text-xs font-semibold text-[#F3F5F8]">
              Debt Simplification Preview — Lisbon Architecture Trip
            </span>
          </div>
          <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
            10 raw IOUs → 4 optimal transfers (60% fewer payments)
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Member Net Balances */}
          <div className="lg:col-span-6 rounded-lg border border-[#222831] bg-[#0D0F12] p-3.5">
            <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[#6B7280]">
              <span>Member Net Balances</span>
              <span>Zero-Sum Ledger</span>
            </div>
            <div className="divide-y divide-[#1A1F27]">
              {DEMO_BALANCES.map((m) => (
                <div key={m.name} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <span className="font-medium text-[#F3F5F8]">{m.name}</span>
                    <span className="ml-2 font-mono text-[10px] text-[#6B7280]">
                      paid {m.paid}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      m.positive ? "text-emerald-400" : "text-rose-300"
                    }`}
                  >
                    {m.net}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Optimal Settlement Plan */}
          <div className="lg:col-span-6 rounded-lg border border-[#222831] bg-[#0D0F12] p-3.5">
            <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[#6B7280]">
              <span>Optimal Settlement Plan</span>
              <span className="text-emerald-400">4 Transfers Settle All</span>
            </div>
            <div className="space-y-2">
              {DEMO_TRANSFERS.map((t) => (
                <div
                  key={`${t.from}-${t.to}`}
                  className="flex items-center justify-between rounded-lg border border-[#222831] bg-[#161B23] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-rose-300">{t.from}</span>
                    <ArrowRight className="h-3 w-3 text-[#6B7280] shrink-0" />
                    <span className="font-medium text-emerald-300">{t.to}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-semibold tabular-nums text-[#F3F5F8]">
                      {t.amount}
                    </span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-amber-400/70" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
