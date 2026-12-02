"use client";

import { useState } from "react";
import { Check, CheckCircle2, X } from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  type MemberRecord,
  type SplitType,
} from "@/lib/types";
import { formatMoney, parseMoneyToCents } from "@/lib/utils";

interface AddExpenseModalProps {
  open: boolean;
  groupId: string;
  currency: string;
  members: MemberRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function AddExpenseModal({
  open,
  groupId,
  currency,
  members,
  onClose,
  onSaved,
}: AddExpenseModalProps) {
  const [title, setTitle] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState<string>("Dining");
  const [paidByMemberId, setPaidByMemberId] = useState(members[0]?.id ?? "");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [splitType, setSplitType] = useState<SplitType>("equal");

  // Equal split selection
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() =>
    members.map((m) => m.id)
  );

  // Exact split string inputs (major currency units)
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});

  // Percentage split inputs
  const [pctInputs, setPctInputs] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (members.length > 0) {
      const base = Math.floor((10000 / members.length)) / 100;
      let sum = 0;
      members.forEach((m, i) => {
        const val = i === members.length - 1 ? Number((100 - sum).toFixed(2)) : base;
        sum += val;
        initial[m.id] = String(val);
      });
    }
    return initial;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const totalCents = parseMoneyToCents(amountInput) ?? 0;

  const exactSumCents = members.reduce((acc, m) => {
    const c = parseMoneyToCents(exactInputs[m.id] || "0") ?? 0;
    return acc + c;
  }, 0);
  const exactDiffCents = totalCents - exactSumCents;

  const pctSum = members.reduce((acc, m) => {
    const val = Number.parseFloat((pctInputs[m.id] || "0").replace(",", "."));
    return acc + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);
  const pctDiff = Number((100 - pctSum).toFixed(2));

  function toggleEqualMember(id: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function distributeEvenlyInExact() {
    if (totalCents <= 0 || members.length === 0) return;
    const base = Math.floor(totalCents / members.length);
    const rem = totalCents - base * members.length;
    const next: Record<string, string> = {};
    members.forEach((m, idx) => {
      next[m.id] = ((base + (idx < rem ? 1 : 0)) / 100).toFixed(2);
    });
    setExactInputs(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (totalCents <= 0) {
      setError("Enter a valid positive amount (e.g. 48.50).");
      return;
    }

    const payload: Record<string, unknown> = {
      title,
      category,
      amountCents: totalCents,
      paidByMemberId,
      splitType,
      expenseDate,
      notes: notes.trim() || null,
    };

    if (splitType === "equal") {
      if (selectedMemberIds.length === 0) {
        setError("Select at least one member to split the expense.");
        return;
      }
      payload.participantIds = selectedMemberIds;
    } else if (splitType === "exact") {
      if (exactDiffCents !== 0) {
        setError(
          `Exact amounts must equal ${formatMoney(totalCents, currency)} (remaining: ${formatMoney(exactDiffCents, currency)}).`
        );
        return;
      }
      payload.exactSplits = members.map((m) => ({
        memberId: m.id,
        shareCents: parseMoneyToCents(exactInputs[m.id] || "0") ?? 0,
      }));
    } else {
      if (Math.abs(pctDiff) > 0.05) {
        setError(`Percentages must total 100% (remaining: ${pctDiff}%).`);
        return;
      }
      payload.percentageSplits = members.map((m) => ({
        memberId: m.id,
        percentage: Math.max(0, Number.parseFloat((pctInputs[m.id] || "0").replace(",", ".")) || 0),
      }));
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save expense.");
        return;
      }

      await onSaved();
      onClose();
    } catch {
      setError("Network error while saving expense.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#232830] bg-[#13171D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#222831] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#F3F5F8]">Add Group Expense</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            title="Close modal"
            className="rounded-md p-1 text-[#949BA8] hover:bg-[#1A1F27] hover:text-[#F3F5F8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="ae-title" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Description *
              </label>
              <input
                id="ae-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Dinner at Bairro Alto"
                required
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ae-amount" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Amount ({currency}) *
              </label>
              <input
                id="ae-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="120.00"
                required
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ae-payer" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Paid By
              </label>
              <select
                id="ae-payer"
                value={paidByMemberId}
                onChange={(e) => setPaidByMemberId(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ae-cat" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Category
              </label>
              <select
                id="ae-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ae-date" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Date
              </label>
              <input
                id="ae-date"
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Split Method Selector */}
          <div className="rounded-xl border border-[#222831] bg-[#0D0F12] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7C8594]">
                Split Mode (Integer-Cents Exact)
              </span>
              <div className="inline-flex rounded-lg border border-[#252B35] bg-[#13171D] p-0.5">
                {(["equal", "exact", "percentage"] as SplitType[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSplitType(mode)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition cursor-pointer ${
                      splitType === mode
                        ? "bg-amber-500/15 text-amber-300"
                        : "text-[#7C8594] hover:text-[#CBD5E1]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {splitType === "equal" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#8B93A1]">
                  <span>Select participants ({selectedMemberIds.length} selected)</span>
                  {totalCents > 0 && selectedMemberIds.length > 0 && (
                    <span className="font-mono text-emerald-300">
                      ~{formatMoney(Math.round(totalCents / selectedMemberIds.length), currency)} / person
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {members.map((m) => {
                    const checked = selectedMemberIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleEqualMember(m.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition cursor-pointer ${
                          checked
                            ? "border-amber-400/40 bg-amber-500/10 text-[#F3F5F8]"
                            : "border-[#222831] bg-[#13171D] text-[#6B7280] hover:text-[#CBD5E1]"
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? "border-amber-400 bg-amber-400/20 text-amber-300"
                              : "border-[#313844] text-transparent"
                          }`}
                        >
                          <Check className="h-2.5 w-2.5" />
                        </span>
                        <span className="truncate">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {splitType === "exact" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={distributeEvenlyInExact}
                    className="text-amber-300 hover:underline cursor-pointer"
                  >
                    Pre-fill evenly
                  </button>
                  {totalCents > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 font-mono ${
                        exactDiffCents === 0 ? "text-emerald-400" : "text-amber-300"
                      }`}
                    >
                      {exactDiffCents === 0 ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Balanced
                        </>
                      ) : (
                        `Remaining: ${formatMoney(exactDiffCents, currency)}`
                      )}
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[#E2E8F0]">{m.name}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={exactInputs[m.id] ?? ""}
                        onChange={(e) =>
                          setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-28 rounded-lg border border-[#252B35] bg-[#13171D] px-2.5 py-1.5 text-right font-mono text-xs text-[#F3F5F8] placeholder:text-[#535B68] focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {splitType === "percentage" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#8B93A1]">Assign percentage shares (Hamilton rounding)</span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono ${
                      Math.abs(pctDiff) <= 0.05 ? "text-emerald-400" : "text-amber-300"
                    }`}
                  >
                    {Math.abs(pctDiff) <= 0.05 ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> 100% Balanced
                      </>
                    ) : (
                      `Remaining: ${pctDiff}%`
                    )}
                  </span>
                </div>
                <div className="space-y-2">
                  {members.map((m) => {
                    const pct = Number.parseFloat((pctInputs[m.id] || "0").replace(",", ".")) || 0;
                    const estCents = Math.round((totalCents * pct) / 100);
                    return (
                      <div key={m.id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#E2E8F0]">{m.name}</span>
                          {totalCents > 0 && (
                            <span className="font-mono text-[10px] text-[#6B7280]">
                              ({formatMoney(estCents, currency)})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={pctInputs[m.id] ?? ""}
                            onChange={(e) =>
                              setPctInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            placeholder="0"
                            className="w-20 rounded-lg border border-[#252B35] bg-[#13171D] px-2.5 py-1.5 text-right font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                          />
                          <span className="font-mono text-xs text-[#6B7280]">%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="ae-notes" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
              Notes (optional)
            </label>
            <input
              id="ae-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt reference, tip included, etc."
              className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          </div>

          <div className="flex shrink-0 justify-end gap-2 border-t border-[#222831] bg-[#10141A] px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#252B35] bg-[#0D0F12] px-4 py-2 text-xs font-medium text-[#949BA8] hover:text-[#F3F5F8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-5 py-2 text-xs font-semibold text-[#1A1002] transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Saving..." : "Add Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
