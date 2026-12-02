"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, LayoutDashboard, LogOut, Split } from "lucide-react";

export interface NavUser {
  id: string;
  email: string;
  name: string;
}

export function Navbar({ initialUser = null }: { initialUser?: NavUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<NavUser | null>(initialUser);
  const [loadingDemo, setLoadingDemo] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data) => {
        if (active) setUser(data.user ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleDemoLogin() {
    setLoadingDemo(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        window.dispatchEvent(new Event("sl-auth-changed"));
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setLoadingDemo(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    window.dispatchEvent(new Event("sl-auth-changed"));
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#232830] bg-[#0D0F12]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/12 text-amber-400 transition group-hover:border-amber-400/60">
              <Split className="h-3.5 w-3.5" />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#F3F5F8]">
              SplitLedger
            </span>
          </Link>

          <nav className="hidden sm:flex items-center gap-1">
            <Link
              href="/"
              className={`rounded-md px-2.5 py-1.5 text-[13px] font-medium transition ${
                pathname === "/"
                  ? "bg-[#191D24] text-[#F3F5F8]"
                  : "text-[#949BA8] hover:text-[#F3F5F8]"
              }`}
            >
              Overview
            </Link>
            {user && (
              <Link
                href="/dashboard"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition ${
                  pathname.startsWith("/dashboard")
                    ? "bg-[#191D24] text-[#F3F5F8]"
                    : "text-[#949BA8] hover:text-[#F3F5F8]"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Groups
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="sm:hidden rounded-md border border-[#232830] bg-[#13171D] px-2.5 py-1.5 text-xs font-medium text-[#F3F5F8]"
              >
                Groups
              </Link>
              <Link
                href="/dashboard"
                className="hidden md:inline-flex items-center gap-2 rounded-md border border-[#252B35] bg-[#13171D] px-2.5 py-1.5 text-xs font-medium text-[#E2E8F0] transition hover:border-amber-400/50 hover:bg-[#191E26] hover:text-white"
                title="Open your SplitLedger workspace"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span>{user.name}</span>
                <ArrowUpRight className="h-3 w-3 text-amber-400" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#232830] bg-[#13171D] px-2.5 py-1.5 text-xs font-medium text-[#949BA8] transition hover:border-[#313844] hover:text-[#F3F5F8] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loadingDemo}
                className="inline-flex items-center gap-1 rounded-md border border-[#232830] bg-[#13171D] px-3 py-1.5 text-xs font-medium text-[#F3F5F8] transition hover:border-[#313844] hover:bg-[#191D24] disabled:opacity-60 cursor-pointer"
              >
                {loadingDemo ? "Loading..." : "Try Demo"}
                <ArrowUpRight className="h-3.5 w-3.5 text-amber-400" />
              </button>
              <Link
                href="/login"
                className="inline-flex items-center rounded-md bg-[#F3F5F8] px-3 py-1.5 text-xs font-semibold text-[#0D0F12] transition hover:bg-white"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
