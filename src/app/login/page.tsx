"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = mode === "login" ? { email, password } : { name, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError(null);
    setLoadingDemo(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not open demo workspace.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoadingDemo(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-[#232830] bg-[#13171D] p-6 sm:p-7 shadow-2xl">
      <div className="grid grid-cols-2 rounded-lg border border-[#252B35] bg-[#0D0F12] p-0.5">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`rounded-md py-2 text-xs font-medium transition cursor-pointer ${
            mode === "login"
              ? "bg-[#1A1F27] text-[#F3F5F8]"
              : "text-[#6B7280] hover:text-[#949BA8]"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`rounded-md py-2 text-xs font-medium transition cursor-pointer ${
            mode === "register"
              ? "bg-[#1A1F27] text-[#F3F5F8]"
              : "text-[#6B7280] hover:text-[#949BA8]"
          }`}
        >
          Create Account
        </button>
      </div>

      <h1 className="mt-6 text-lg font-semibold tracking-[-0.02em] text-[#F3F5F8]">
        {mode === "login" ? "Welcome back" : "Create your SplitLedger workspace"}
      </h1>
      <p className="mt-1 text-xs text-[#8B93A1]">
        {mode === "login"
          ? "Sign in to manage shared groups, expenses, and optimal settlements."
          : "Track trip expenses, shared flats, and instant minimum-transfer settlements."}
      </p>

      <button
        type="button"
        onClick={handleDemo}
        disabled={loadingDemo}
        className="mt-5 w-full inline-flex items-center justify-between rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/15 disabled:opacity-60 cursor-pointer"
      >
        <span>
          {loadingDemo ? "Opening Demo Workspace..." : "One-Click Demo Groups (Lisbon & Loft)"}
        </span>
        <ArrowUpRight className="h-4 w-4" />
      </button>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#222831]" />
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6B7280]">
          or email
        </span>
        <div className="h-px flex-1 bg-[#222831]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" && (
          <div>
            <label htmlFor="sl-name" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
              Name
            </label>
            <input
              id="sl-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              required
              className="w-full rounded-lg border border-[#252B35] bg-[#1A1F27] px-3.5 py-2.5 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400/60 focus:outline-none"
            />
          </div>
        )}

        <div>
          <label htmlFor="sl-email" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
            Email
          </label>
          <input
            id="sl-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            className="w-full rounded-lg border border-[#252B35] bg-[#1A1F27] px-3.5 py-2.5 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400/60 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="sl-password" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
            Password
          </label>
          <input
            id="sl-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "register" ? "At least 8 characters" : "••••••••"}
            required
            minLength={mode === "register" ? 8 : 1}
            className="w-full rounded-lg border border-[#252B35] bg-[#1A1F27] px-3.5 py-2.5 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400/60 focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-4 py-2.5 text-xs font-semibold text-[#1A1002] transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
        >
          {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#0D0F12]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <Suspense
          fallback={
            <div className="h-96 w-full max-w-md animate-pulse rounded-xl border border-[#232830] bg-[#13171D]" />
          }
        >
          <LoginFormContent />
        </Suspense>
      </main>
    </div>
  );
}
