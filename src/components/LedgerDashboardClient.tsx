"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Home,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Share2,
  Shuffle,
  Split,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  type CurrencyCode,
  type ExpenseRecord,
  type GroupDetailPayload,
  type GroupRecord,
  type SimplifiedTransfer,
} from "@/lib/types";
import { formatMoney } from "@/lib/utils";
import { useOrigin } from "@/lib/use-origin";
import { CreateGroupModal } from "./CreateGroupModal";
import { AddExpenseModal } from "./AddExpenseModal";
import { SettleModal } from "./SettleModal";
import { LedgerCharts } from "./LedgerCharts";
import { DebtGraphVisualizer } from "./DebtGraphVisualizer";

interface LedgerDashboardClientProps {
  user: { id: string; name: string; email: string };
}

const DEMO_ACCOUNT_EMAIL = "demo@splitledger.dev";

export function LedgerDashboardClient({ user }: LedgerDashboardClientProps) {
  const router = useRouter();
  const origin = useOrigin();
  const isDemoAccount = user.email === DEMO_ACCOUNT_EMAIL;

  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GroupDetailPayload | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [tab, setTab] = useState<"settle" | "expenses" | "analytics">("settle");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Modals
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [createGroupKey, setCreateGroupKey] = useState(0);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [addExpenseKey, setAddExpenseKey] = useState(0);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleKey, setSettleKey] = useState(0);
  const [prefillTransfer, setPrefillTransfer] = useState<SimplifiedTransfer | null>(null);

  // Inline member add, group settings edit, & reminder copy
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedReminderKey, setCopiedReminderKey] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  // Inline Group Settings state
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupDesc, setEditGroupDesc] = useState("");
  const [editGroupCurrency, setEditGroupCurrency] = useState<CurrencyCode>("EUR");
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  const detailSeqRef = useRef(0);
  const detailAbortRef = useRef<AbortController | null>(null);

  const loadGroupDetail = useCallback(async (groupId: string) => {
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = ++detailSeqRef.current;

    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/groups/${groupId}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok && seq === detailSeqRef.current) {
        const payload = (await res.json()) as GroupDetailPayload;
        if (seq === detailSeqRef.current) {
          setDetail(payload);
          setEditGroupName(payload.group.name);
          setEditGroupDesc(payload.group.description ?? "");
          setEditGroupCurrency((payload.group.currency as CurrencyCode) || "EUR");
          setSettingsSavedMsg(null);
        }
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      if (seq === detailSeqRef.current) {
        setLoadingDetail(false);
      }
    }
  }, []);

  const loadGroupsList = useCallback(
    async (preferredGroupId?: string | null) => {
      const res = await fetch("/api/groups", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const nextGroups = (data.groups ?? []) as GroupRecord[];
      setGroups(nextGroups);

      const targetId =
        preferredGroupId && nextGroups.some((g) => g.id === preferredGroupId)
          ? preferredGroupId
          : selectedGroupId && nextGroups.some((g) => g.id === selectedGroupId)
            ? selectedGroupId
            : nextGroups[0]?.id ?? null;

      setSelectedGroupId(targetId);
      if (targetId) {
        await loadGroupDetail(targetId);
      } else {
        setDetail(null);
      }
    },
    [selectedGroupId, loadGroupDetail]
  );

  // Initial load on mount
  useEffect(() => {
    let active = true;
    fetch("/api/groups", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { groups: [] }))
      .then((data) => {
        if (!active) return;
        const list = (data.groups ?? []) as GroupRecord[];
        setGroups(list);
        const firstId = list[0]?.id ?? null;
        setSelectedGroupId(firstId);
        setLoadingGroups(false);
        if (firstId) {
          loadGroupDetail(firstId);
        }
      })
      .catch(() => {
        if (active) setLoadingGroups(false);
      });
    return () => {
      active = false;
    };
  }, [loadGroupDetail]);

  async function handleSelectGroup(groupId: string) {
    setSelectedGroupId(groupId);
    setMemberError(null);
    await loadGroupDetail(groupId);
  }

  async function handleRefreshActiveGroup() {
    if (!selectedGroupId) return;
    await loadGroupsList(selectedGroupId);
  }

  async function handleDeleteExpense(expenseId: string, title: string) {
    if (!selectedGroupId) return;
    const ok = window.confirm(`Delete expense "${title}"?`);
    if (!ok) return;
    const res = await fetch(`/api/groups/${selectedGroupId}/expenses/${expenseId}`, {
      method: "DELETE",
    });
    if (res.ok) await handleRefreshActiveGroup();
  }

  async function handleDeleteSettlement(settlementId: string) {
    if (!selectedGroupId) return;
    const ok = window.confirm("Undo this recorded settlement payment?");
    if (!ok) return;
    const res = await fetch(`/api/groups/${selectedGroupId}/settlements/${settlementId}`, {
      method: "DELETE",
    });
    if (res.ok) await handleRefreshActiveGroup();
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGroupId || !newMemberName.trim()) return;
    setMemberError(null);
    setAddingMember(true);
    try {
      const res = await fetch(`/api/groups/${selectedGroupId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newMemberName.trim(),
          email: newMemberEmail.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMemberError(data.error || "Could not add member.");
        return;
      }
      setNewMemberName("");
      setNewMemberEmail("");
      await handleRefreshActiveGroup();
    } finally {
      setAddingMember(false);
    }
  }

  async function handleRemoveMember(memberId: string, name: string) {
    if (!selectedGroupId) return;
    setMemberError(null);
    const ok = window.confirm(`Remove ${name} from this group?`);
    if (!ok) return;
    const res = await fetch(`/api/groups/${selectedGroupId}/members/${memberId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setMemberError(data.error || "Could not remove member.");
      return;
    }
    await handleRefreshActiveGroup();
  }

  async function handleDeleteGroup() {
    if (!detail) return;
    const ok = window.confirm(
      `Delete group "${detail.group.name}" and all its expenses and settlements permanently?`
    );
    if (!ok) return;
    const res = await fetch(`/api/groups/${detail.group.id}`, { method: "DELETE" });
    if (res.ok) {
      await loadGroupsList(null);
    }
  }

  async function handleResetDemo() {
    if (!isDemoAccount || resettingDemo) return;
    const ok = window.confirm(
      "Restore Demo Workspace back to the clean Lisbon Architecture Trip & Warsaw Loft groups?"
    );
    if (!ok) return;
    setResettingDemo(true);
    try {
      const res = await fetch("/api/auth/demo/reset", { method: "POST" });
      if (res.ok) {
        setSearch("");
        setCategoryFilter("all");
        setTab("settle");
        await loadGroupsList(null);
      }
    } finally {
      setResettingDemo(false);
    }
  }

  async function handleCopyShareLink() {
    if (!detail) return;
    const base = origin || "https://spledger.vercel.app";
    const shareUrl = `${base}/s/${detail.group.share_slug}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  }

  async function handleCopyTransferReminder(tr: SimplifiedTransfer) {
    if (!detail) return;
    const base = origin || "https://spledger.vercel.app";
    const shareUrl = `${base}/s/${detail.group.share_slug}`;
    const amt = formatMoney(tr.amountCents, detail.group.currency);
    const msg = `Hey ${tr.fromName} — ${detail.group.name} simplified down to ${detail.ledger.simplifiedTransferCount} transfer${detail.ledger.simplifiedTransferCount === 1 ? "" : "s"}! Your balance is ${amt} to ${tr.toName}. Full breakdown: ${shareUrl}`;
    await navigator.clipboard.writeText(msg);
    const key = `${tr.fromMemberId}-${tr.toMemberId}`;
    setCopiedReminderKey(key);
    setTimeout(() => setCopiedReminderKey(null), 1800);
  }

  async function handleCopyFullSummary() {
    if (!detail) return;
    const base = origin || "https://spledger.vercel.app";
    const shareUrl = `${base}/s/${detail.group.share_slug}`;
    const lines = [
      `${detail.group.name} — Settlement Summary (${formatMoney(detail.ledger.totalSpendCents, detail.group.currency)} total)`,
      ...detail.ledger.transfers.map(
        (tr) => `• ${tr.fromName} → ${tr.toName}: ${formatMoney(tr.amountCents, detail.group.currency)}`
      ),
      `Full ledger: ${shareUrl}`,
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 1800);
  }

  async function handleSaveGroupSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !editGroupName.trim()) return;
    setSavingSettings(true);
    setSettingsSavedMsg(null);
    try {
      const res = await fetch(`/api/groups/${detail.group.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editGroupName.trim(),
          description: editGroupDesc.trim() || null,
          currency: editGroupCurrency,
        }),
      });
      if (res.ok) {
        await handleRefreshActiveGroup();
        setSettingsSavedMsg("Group settings saved.");
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  const memberNameMap = new Map(detail?.members.map((m) => [m.id, m.name]) ?? []);
  const currency = detail?.group.currency ?? "EUR";

  const filteredExpenses = (detail?.expenses ?? []).filter((exp) => {
    if (categoryFilter !== "all" && exp.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const payerName = memberNameMap.get(exp.paid_by_member_id) ?? "";
      const hay = `${exp.title} ${exp.category} ${payerName} ${exp.notes ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const maxAbsBalance = Math.max(
    ...(detail?.ledger.balances.map((b) => Math.abs(b.netCents)) ?? [1]),
    1
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#0D0F12] text-[#F3F5F8]">
      {/* Slim Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#232830] bg-[#0A0C0F]">
        <div className="flex h-14 items-center justify-between border-b border-[#232830] px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/12 text-amber-400">
              <Split className="h-3.5 w-3.5" />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#F3F5F8]">
              SplitLedger
            </span>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="flex items-center justify-between px-2.5 pb-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#636B78]">
              Groups ({groups.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setCreateGroupKey((k) => k + 1);
                setCreateGroupOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-amber-400 hover:bg-amber-500/10 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              New
            </button>
          </div>

          {groups.length === 0 && !loadingGroups ? (
            <div className="rounded-lg border border-dashed border-[#232830] p-3 text-center text-[11px] text-[#6B7280]">
              No groups yet.
            </div>
          ) : (
            <div className="space-y-1">
              {groups.map((g) => {
                const active = g.id === selectedGroupId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSelectGroup(g.id)}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition cursor-pointer ${
                      active
                        ? "border-amber-400/30 bg-amber-500/10 text-[#F3F5F8]"
                        : "border-transparent text-[#949BA8] hover:bg-[#14171C] hover:text-[#F3F5F8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{g.name}</span>
                      <span className="shrink-0 rounded bg-[#0D0F12] px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                        {g.currency}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#6B7280]">
                      <span>{g.member_count ?? 0} members</span>
                      <span className="tabular-nums">
                        {formatMoney(g.total_spend_cents ?? 0, g.currency)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-5 px-2.5 pb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#636B78]">
            Tools
          </div>
          {detail && (
            <>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#949BA8] transition hover:bg-[#14171C] hover:text-[#F3F5F8] cursor-pointer"
              >
                {copiedShare ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Share2 className="h-4 w-4 text-amber-400" />
                )}
                {copiedShare ? "Share Link Copied!" : "Copy Share Link"}
              </button>
              <Link
                href={`/s/${detail.group.share_slug}`}
                target="_blank"
                className="flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-[#949BA8] transition hover:bg-[#14171C] hover:text-[#F3F5F8]"
              >
                <span className="flex items-center gap-2.5">
                  <ExternalLink className="h-4 w-4 text-[#636B78]" />
                  Public Summary
                </span>
              </Link>
              <a
                href={`/api/groups/${detail.group.id}/export`}
                download={`splitledger-${detail.group.share_slug}.csv`}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#949BA8] transition hover:bg-[#14171C] hover:text-[#F3F5F8]"
              >
                <Download className="h-4 w-4 text-[#636B78]" />
                Export CSV Ledger
              </a>
            </>
          )}
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#949BA8] transition hover:bg-[#14171C] hover:text-[#F3F5F8]"
          >
            <Home className="h-4 w-4 text-[#636B78]" />
            Overview
          </Link>
          <a
            href="/api/health"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-[#949BA8] transition hover:bg-[#14171C] hover:text-[#F3F5F8]"
          >
            <span className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-[#636B78]" />
              API Health
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </a>
        </nav>

        <div className="border-t border-[#232830] p-3.5 space-y-3">
          <div className="rounded-lg border border-[#232830] bg-[#13171D] p-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/15 font-mono text-xs font-semibold text-amber-300">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-[#F3F5F8]">{user.name}</div>
                <div className="truncate font-mono text-[10px] text-[#636B78]">{user.email}</div>
              </div>
            </div>
            {isDemoAccount && (
              <button
                type="button"
                disabled={resettingDemo}
                onClick={handleResetDemo}
                className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-amber-400/25 bg-amber-500/10 py-1.5 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/15 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className={`h-3 w-3 ${resettingDemo ? "animate-spin" : ""}`} />
                {resettingDemo ? "Resetting..." : "Reset Demo Data"}
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#232830] bg-[#0D0F12] py-1.5 text-[11px] font-medium text-[#949BA8] transition hover:border-[#313844] hover:text-[#F3F5F8] cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
              Sign out
            </button>
          </div>
          <div className="px-1 text-[11px] text-[#636B78]">
            Built by <span className="text-[#949BA8]">Wojciech Kozłowski</span>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[#232830] bg-[#0A0C0F]/90 px-4 backdrop-blur-xl">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/12 text-amber-400">
            <Split className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-semibold text-[#F3F5F8]">SplitLedger</span>
        </Link>
        <div className="flex items-center gap-1.5">
          {isDemoAccount && (
            <button
              type="button"
              disabled={resettingDemo}
              onClick={handleResetDemo}
              className="rounded-md border border-amber-400/30 bg-[#13171D] p-1.5 text-amber-300"
              aria-label="Reset Demo Data"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resettingDemo ? "animate-spin" : ""}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCreateGroupKey((k) => k + 1);
              setCreateGroupOpen(true);
            }}
            className="rounded-md border border-[#232830] bg-[#13171D] px-2.5 py-1.5 text-xs font-medium text-[#F3F5F8]"
          >
            + Group
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-[#232830] bg-[#13171D] p-1.5 text-[#949BA8]"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 sm:px-6 lg:px-7 space-y-4">
          {/* Mobile Group Selector */}
          {groups.length > 0 && (
            <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleSelectGroup(g.id)}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    g.id === selectedGroupId
                      ? "border-amber-400/40 bg-amber-500/12 text-amber-300"
                      : "border-[#232830] bg-[#13171D] text-[#949BA8]"
                  }`}
                >
                  {g.name} ({g.currency})
                </button>
              ))}
            </div>
          )}

          {loadingGroups || (selectedGroupId && !detail) ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl border border-[#232830] bg-[#13171D]" />
              <div className="h-80 animate-pulse rounded-xl border border-[#232830] bg-[#13171D]" />
            </div>
          ) : !detail ? (
            /* Empty State — First Time Personal Account */
            <div className="rounded-xl border border-[#232830] bg-[#13171D] p-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10 text-amber-400">
                <Users className="h-5 w-5" />
              </div>
              <h1 className="mt-4 text-base font-semibold text-[#F3F5F8]">
                Create your first expense group
              </h1>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-[#8B93A1]">
                Split group trips, apartment bills, or shared dinners with exact integer-cents
                accounting and automatic minimum-transfer debt simplification.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCreateGroupKey((k) => k + 1);
                  setCreateGroupOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-5 py-2.5 text-xs font-semibold text-[#1A1002] transition hover:brightness-110 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create Expense Group
              </button>
            </div>
          ) : (
            <div className={`space-y-4 transition-opacity ${loadingDetail ? "opacity-75" : "opacity-100"}`}>
              {/* Top Group Header & Actions Bar */}
              <div className="rounded-xl border border-[#232830] bg-[#13171D] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-[#F3F5F8]">
                        {detail.group.name}
                      </h1>
                      <span className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-300">
                        {detail.group.currency}
                      </span>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        {detail.members.length} members · {detail.expenses.length} expenses
                      </span>
                    </div>
                    {detail.group.description && (
                      <p className="mt-1 text-xs text-[#8B93A1]">{detail.group.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex rounded-lg border border-[#252B35] bg-[#0D0F12] p-0.5">
                      <button
                        type="button"
                        onClick={() => setTab("settle")}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                          tab === "settle"
                            ? "bg-[#1A1F27] text-amber-300"
                            : "text-[#6B7280] hover:text-[#949BA8]"
                        }`}
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        Settle Up
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab("expenses")}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                          tab === "expenses"
                            ? "bg-[#1A1F27] text-amber-300"
                            : "text-[#6B7280] hover:text-[#949BA8]"
                        }`}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Ledger
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab("analytics")}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                          tab === "analytics"
                            ? "bg-[#1A1F27] text-amber-300"
                            : "text-[#6B7280] hover:text-[#949BA8]"
                        }`}
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        Charts &amp; Members
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPrefillTransfer(null);
                        setSettleKey((k) => k + 1);
                        setSettleOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/15 cursor-pointer"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Settle
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingExpense(null);
                        setAddExpenseKey((k) => k + 1);
                        setAddExpenseOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#1A1002] transition hover:brightness-110 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Expense
                    </button>
                  </div>
                </div>
              </div>

              {/* 4-Metric Unified Financial KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-xl border border-[#232830] bg-[#13171D] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
                <div className="p-4 sm:px-5">
                  <div className="text-[11px] font-medium text-[#8B93A1]">Total Group Spend</div>
                  <div className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#F3F5F8]">
                    {formatMoney(detail.ledger.totalSpendCents, currency)}
                  </div>
                </div>

                <div className="border-l border-[#222831] p-4 sm:px-5">
                  <div className="text-[11px] font-medium text-[#8B93A1]">Outstanding Debt</div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-semibold tracking-[-0.02em] tabular-nums ${
                        detail.ledger.isAllSettled ? "text-emerald-400" : "text-[#F3F5F8]"
                      }`}
                    >
                      {formatMoney(detail.ledger.outstandingDebtCents, currency)}
                    </span>
                  </div>
                </div>

                <div className="border-t border-[#222831] lg:border-t-0 lg:border-l p-4 sm:px-5">
                  <div className="text-[11px] font-medium text-[#8B93A1]">Recorded Settlements</div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums text-emerald-300">
                      {formatMoney(detail.ledger.totalSettledCents, currency)}
                    </span>
                    <span className="font-mono text-[10px] text-[#636B78]">
                      ({detail.settlements.length})
                    </span>
                  </div>
                </div>

                <div
                  className="border-t border-l border-[#222831] lg:border-t-0 p-4 sm:px-5"
                  style={{
                    background:
                      "radial-gradient(circle at 80% 45%, rgba(245, 158, 11, 0.14), rgba(217, 119, 6, 0.04) 55%, transparent 80%)",
                  }}
                >
                  <div className="text-[11px] font-medium text-[#8B93A1]">Optimal Transfers</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                    <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#F3F5F8]">
                      {detail.ledger.simplifiedTransferCount}
                    </span>
                    {detail.ledger.transfersSaved > 0 ? (
                      <span className="font-mono text-[10px] text-amber-300">
                        from {detail.ledger.rawPairwiseEdges} IOUs (-{detail.ledger.transferReductionPct}%)
                      </span>
                    ) : detail.ledger.isAllSettled ? (
                      <span className="font-mono text-[10px] text-emerald-400">All settled</span>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* TAB 1: Settle Up, Net Member Balances, & Visual Debt Graph */}
              {tab === "settle" && (
                <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                  {/* Left: Minimum-Transfer Settlement Plan */}
                  <section className="xl:col-span-6 rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
                          <Shuffle className="h-3.5 w-3.5 text-amber-400" />
                          Minimum-Transfer Settlement Plan
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#7C8594]">
                          Greedy min-cash-flow algorithm collapses all pairwise debts
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!detail.ledger.isAllSettled && (
                          <button
                            type="button"
                            onClick={handleCopyFullSummary}
                            className="inline-flex items-center gap-1 rounded-md border border-[#252B35] bg-[#0D0F12] px-2 py-1 text-[10px] font-medium text-[#CBD5E1] hover:border-amber-400/40 hover:text-amber-300 cursor-pointer"
                            title="Copy all transfers for group chat"
                          >
                            {copiedSummary ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <MessageSquare className="h-3 w-3 text-amber-400" />
                            )}
                            {copiedSummary ? "Copied!" : "Copy Summary"}
                          </button>
                        )}
                        {detail.ledger.transfersSaved > 0 && (
                          <span className="shrink-0 whitespace-nowrap rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 font-mono text-[10px] text-amber-300">
                            {detail.ledger.rawPairwiseEdges} → {detail.ledger.simplifiedTransferCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {detail.ledger.isAllSettled ? (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-6 text-center">
                        <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400" />
                        <div className="mt-2 text-sm font-semibold text-emerald-300">
                          Everyone is settled up!
                        </div>
                        <p className="mt-1 text-xs text-[#8B93A1]">
                          All group expenses balance to zero. Add a new expense anytime.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {detail.ledger.transfers.map((tr) => {
                          const remKey = `${tr.fromMemberId}-${tr.toMemberId}`;
                          const isCopied = copiedReminderKey === remKey;
                          return (
                            <div
                              key={remKey}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#222831] bg-[#0F1319] px-4 py-3"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="rounded-md bg-rose-500/12 border border-rose-500/20 px-2 py-1 text-xs font-medium text-rose-300">
                                  {tr.fromName}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] shrink-0" />
                                <span className="rounded-md bg-emerald-500/12 border border-emerald-500/20 px-2 py-1 text-xs font-medium text-emerald-300">
                                  {tr.toName}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F8] mr-1">
                                  {formatMoney(tr.amountCents, currency)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyTransferReminder(tr)}
                                  title="Copy WhatsApp/chat payment reminder"
                                  aria-label={`Copy payment reminder for ${tr.fromName}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#252B35] bg-[#13171D] px-2 py-1.5 text-[11px] font-medium text-[#CBD5E1] transition hover:border-amber-400/40 hover:text-amber-300 cursor-pointer"
                                >
                                  {isCopied ? (
                                    <Check className="h-3 w-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3 text-amber-400" />
                                  )}
                                  {isCopied ? "Copied" : "Remind"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPrefillTransfer(tr);
                                    setSettleKey((k) => k + 1);
                                    setSettleOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20 cursor-pointer"
                                >
                                  <Check className="h-3 w-3" />
                                  Mark Settled
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Settlement History */}
                    {detail.settlements.length > 0 && (
                      <div className="border-t border-[#1E242D] pt-4">
                        <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6B7280]">
                          Recorded Settlements ({detail.settlements.length})
                        </div>
                        <div className="space-y-2">
                          {detail.settlements.map((st) => (
                            <div
                              key={st.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#1E242D] bg-[#0D0F12] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-[#CBD5E1]">
                                    {memberNameMap.get(st.from_member_id) ?? "Member"}
                                  </span>
                                  <ArrowRight className="h-3 w-3 text-[#6B7280]" />
                                  <span className="font-medium text-emerald-300">
                                    {memberNameMap.get(st.to_member_id) ?? "Member"}
                                  </span>
                                  <span className="font-mono text-[10px] text-[#6B7280]">
                                    · {st.settled_at}
                                  </span>
                                </div>
                                {st.note && (
                                  <div className="mt-0.5 truncate text-[11px] text-[#7C8594]">
                                    {st.note}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono font-semibold tabular-nums text-emerald-400">
                                  {formatMoney(st.amount_cents, currency)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSettlement(st.id)}
                                  title="Undo settlement"
                                  aria-label="Undo settlement"
                                  className="rounded p-1 text-[#6B7280] hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Right: Net Member Balances */}
                  <section className="xl:col-span-6 rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
                          <Users className="h-3.5 w-3.5 text-amber-400" />
                          Net Member Balances
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#7C8594]">
                          Paid out-of-pocket minus fair share, adjusted for settlements
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap rounded-md border border-[#232830] bg-[#0D0F12] px-2.5 py-1 font-mono text-[10px] text-[#949BA8]">
                        Zero-sum verified
                      </span>
                    </div>

                    <div className="space-y-3">
                      {detail.ledger.balances.map((bal) => {
                        const pct = Math.round((Math.abs(bal.netCents) / maxAbsBalance) * 100);
                        const isCredit = bal.netCents > 0;
                        const isZero = bal.netCents === 0;
                        return (
                          <div
                            key={bal.memberId}
                            className="rounded-xl border border-[#222831] bg-[#0F1319] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-semibold ${bal.avatarColor}`}
                                >
                                  {bal.name.slice(0, 1).toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-[#F3F5F8]">
                                    {bal.name}
                                  </div>
                                  <div className="font-mono text-[10px] text-[#7C8594]">
                                    Paid {formatMoney(bal.paidCents, currency)} · Share{" "}
                                    {formatMoney(bal.owedCents, currency)}
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div
                                  className={`font-mono text-sm font-semibold tabular-nums ${
                                    isZero
                                      ? "text-[#8B93A1]"
                                      : isCredit
                                        ? "text-emerald-400"
                                        : "text-rose-300"
                                  }`}
                                >
                                  {formatMoney(bal.netCents, currency, true)}
                                </div>
                                <div className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#6B7280]">
                                  {isZero ? "Settled" : isCredit ? "Gets back" : "Owes"}
                                </div>
                              </div>
                            </div>

                            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1A2029]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isZero
                                    ? "bg-[#313844]"
                                    : isCredit
                                      ? "bg-emerald-400"
                                      : "bg-rose-400"
                                }`}
                                style={{ width: `${isZero ? 0 : Math.max(pct, 6)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Interactive Before vs. After Debt Graph Visualizer */}
                <DebtGraphVisualizer
                  currency={currency}
                  balances={detail.ledger.balances}
                  rawTransfers={detail.ledger.rawTransfers}
                  simplifiedTransfers={detail.ledger.transfers}
                  transferReductionPct={detail.ledger.transferReductionPct}
                />
                </div>
              )}

              {/* TAB 2: Expense Ledger */}
              {tab === "expenses" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#232830] bg-[#13171D] p-3">
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[180px] max-w-xs">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search expenses, payer, or notes..."
                          className="w-full rounded-lg border border-[#252B35] bg-[#1A1F27] py-1.5 pl-8 pr-3 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400/60 focus:outline-none"
                        />
                      </div>

                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        aria-label="Filter by category"
                        className="rounded-lg border border-[#252B35] bg-[#1A1F27] px-2.5 py-1.5 text-xs text-[#CBD5E1] focus:border-amber-400/60 focus:outline-none"
                      >
                        <option value="all">All Categories</option>
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <a
                      href={`/api/groups/${detail.group.id}/export`}
                      download={`splitledger-${detail.group.share_slug}.csv`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#343C4A] hover:text-[#F3F5F8]"
                    >
                      <Download className="h-3.5 w-3.5 text-amber-400" />
                      Export CSV
                    </a>
                  </div>

                  <div className="rounded-xl border border-[#232830] bg-[#13171D] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#222831] bg-[#10141A] text-[11px] font-medium text-[#7C8594]">
                            <th className="py-3 pl-5 pr-3 font-medium">Expense &amp; Split Breakdown</th>
                            <th className="py-3 px-3 font-medium">Category</th>
                            <th className="py-3 px-3 font-medium">Paid By</th>
                            <th className="py-3 px-3 font-medium">Date</th>
                            <th className="py-3 px-3 font-medium text-right">Amount</th>
                            <th className="py-3 pl-3 pr-5 font-medium text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1D222B]">
                          {filteredExpenses.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-12 text-center text-xs text-[#6B7280]">
                                {detail.expenses.length === 0
                                  ? "No expenses logged yet. Click + Add Expense to start splitting."
                                  : "No expenses match your current filter."}
                              </td>
                            </tr>
                          ) : (
                            filteredExpenses.map((exp) => (
                              <tr key={exp.id} className="transition hover:bg-[#191E26]">
                                <td className="py-3.5 pl-5 pr-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[#F3F5F8]">{exp.title}</span>
                                    <span className="rounded border border-[#252B35] bg-[#0D0F12] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#949BA8]">
                                      {exp.split_type}
                                    </span>
                                  </div>
                                  {exp.notes && (
                                    <div className="mt-0.5 text-[11px] text-[#7C8594]">{exp.notes}</div>
                                  )}
                                  {exp.splits && exp.splits.length > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                      {exp.splits.map((sp) => (
                                        <span
                                          key={sp.id}
                                          className="rounded bg-[#0D0F12] px-1.5 py-0.5 font-mono text-[10px] text-[#8B93A1]"
                                        >
                                          {memberNameMap.get(sp.member_id) ?? "Member"}:{" "}
                                          <span className="text-[#CBD5E1]">
                                            {formatMoney(sp.share_cents, currency)}
                                          </span>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 whitespace-nowrap">
                                  <span className="rounded border border-amber-400/20 bg-amber-500/8 px-2 py-0.5 text-[11px] text-amber-300">
                                    {exp.category}
                                  </span>
                                </td>
                                <td className="py-3.5 px-3 whitespace-nowrap font-medium text-[#CBD5E1]">
                                  {memberNameMap.get(exp.paid_by_member_id) ?? "Unknown"}
                                </td>
                                <td className="py-3.5 px-3 whitespace-nowrap font-mono text-[11px] tabular-nums text-[#8B93A1]">
                                  {exp.expense_date}
                                </td>
                                <td className="py-3.5 px-3 whitespace-nowrap text-right font-mono text-xs font-semibold tabular-nums text-[#F3F5F8]">
                                  {formatMoney(exp.amount_cents, currency)}
                                </td>
                                <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingExpense(exp);
                                        setAddExpenseKey((k) => k + 1);
                                        setAddExpenseOpen(true);
                                      }}
                                      title="Edit expense"
                                      aria-label={`Edit ${exp.title}`}
                                      className="rounded-md p-1.5 text-[#7C8594] hover:bg-[#232830] hover:text-amber-300 cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExpense(exp.id, exp.title)}
                                      title="Delete expense"
                                      aria-label={`Delete ${exp.title}`}
                                      className="rounded-md p-1.5 text-[#7C8594] hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Charts, Group Settings, & Members Manager */}
              {tab === "analytics" && (
                <div className="space-y-4">
                  <LedgerCharts
                    currency={currency}
                    categories={detail.ledger.categories}
                    balances={detail.ledger.balances}
                  />

                  {/* Inline Group Settings */}
                  <section className="rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
                          <Settings2 className="h-3.5 w-3.5 text-amber-400" />
                          Group Settings
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#7C8594]">
                          Update group title, description, or display currency
                        </p>
                      </div>
                      {settingsSavedMsg && (
                        <span className="font-mono text-[11px] text-emerald-400">
                          {settingsSavedMsg}
                        </span>
                      )}
                    </div>

                    <form
                      onSubmit={handleSaveGroupSettings}
                      className="grid grid-cols-1 gap-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <label
                          htmlFor="gs-name"
                          className="mb-1 block text-[11px] font-medium text-[#8B93A1]"
                        >
                          Group Name
                        </label>
                        <input
                          id="gs-name"
                          type="text"
                          value={editGroupName}
                          onChange={(e) => setEditGroupName(e.target.value)}
                          required
                          className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label
                          htmlFor="gs-desc"
                          className="mb-1 block text-[11px] font-medium text-[#8B93A1]"
                        >
                          Description
                        </label>
                        <input
                          id="gs-desc"
                          type="text"
                          value={editGroupDesc}
                          onChange={(e) => setEditGroupDesc(e.target.value)}
                          placeholder="Trip details or billing cycle"
                          className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label
                          htmlFor="gs-cur"
                          className="mb-1 block text-[11px] font-medium text-[#8B93A1]"
                        >
                          Currency
                        </label>
                        <select
                          id="gs-cur"
                          value={editGroupCurrency}
                          onChange={(e) => setEditGroupCurrency(e.target.value as CurrencyCode)}
                          className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-2 py-2 font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                        >
                          {CURRENCIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 flex items-end">
                        <button
                          type="submit"
                          disabled={savingSettings || !editGroupName.trim()}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/12 px-3 py-2 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingSettings ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </form>
                  </section>

                  <section className="rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
                          <UserPlus className="h-3.5 w-3.5 text-amber-400" />
                          Group Members &amp; Settings
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#7C8594]">
                          Add participants or share the read-only summary link with the group
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyShareLink}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-amber-400/40 hover:text-amber-300 cursor-pointer"
                        >
                          {copiedShare ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-amber-400" />
                          )}
                          {copiedShare ? "Copied Link" : "Copy Share Link"}
                        </button>
                        <button
                          type="button"
                          onClick={handleDeleteGroup}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Group
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleAddMember} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="Member name (e.g. Karolina)"
                        required
                        className="sm:col-span-5 rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
                      />
                      <input
                        type="email"
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        placeholder="Optional email"
                        className="sm:col-span-5 rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={addingMember || !newMemberName.trim()}
                        className="sm:col-span-2 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-[#1A1002] transition hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                      >
                        {addingMember ? "Adding..." : "Add Member"}
                      </button>
                    </form>

                    {memberError && (
                      <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                        {memberError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {detail.members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#222831] bg-[#0D0F12] px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-semibold ${m.avatar_color}`}
                            >
                              {m.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-[#F3F5F8]">
                                {m.name}
                              </div>
                              {m.email && (
                                <div className="truncate font-mono text-[10px] text-[#6B7280]">
                                  {m.email}
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.id, m.name)}
                            title={`Remove ${m.name}`}
                            aria-label={`Remove ${m.name}`}
                            className="rounded p-1 text-[#6B7280] hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <CreateGroupModal
        key={createGroupKey}
        open={createGroupOpen}
        defaultOwnerName={user.name.split(" ")[0] || "Me"}
        onClose={() => setCreateGroupOpen(false)}
        onCreated={async (createdGroup) => {
          await loadGroupsList(createdGroup.id);
        }}
      />

      {detail && (
        <>
          <AddExpenseModal
            key={addExpenseKey}
            open={addExpenseOpen}
            groupId={detail.group.id}
            currency={detail.group.currency}
            members={detail.members}
            editingExpense={editingExpense}
            onClose={() => {
              setAddExpenseOpen(false);
              setEditingExpense(null);
            }}
            onSaved={handleRefreshActiveGroup}
          />

          <SettleModal
            key={settleKey}
            open={settleOpen}
            groupId={detail.group.id}
            currency={detail.group.currency}
            members={detail.members}
            balances={detail.ledger.balances}
            transfers={detail.ledger.transfers}
            prefillTransfer={prefillTransfer}
            onClose={() => setSettleOpen(false)}
            onSettled={handleRefreshActiveGroup}
          />
        </>
      )}
    </div>
  );
}
