"use client";

import { useState } from "react";
import { Check, CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { splitItemizedCents } from "@/lib/debt-engine";
import {
  EXPENSE_CATEGORIES,
  type ExpenseRecord,
  type MemberRecord,
  type SplitType,
} from "@/lib/types";
import { formatMoney, parseMoneyToCents } from "@/lib/utils";

interface AddExpenseModalProps {
  open: boolean;
  groupId: string;
  currency: string;
  members: MemberRecord[];
  editingExpense?: ExpenseRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface DraftLineItem {
  id: string;
  label: string;
  price: string;
  memberIds: string[];
}

export function AddExpenseModal({
  open,
  groupId,
  currency,
  members,
  editingExpense = null,
  onClose,
  onSaved,
}: AddExpenseModalProps) {
  const isEditing = Boolean(editingExpense);
  const initialSplitType: SplitType = editingExpense
    ? editingExpense.split_type === "itemized"
      ? "exact"
      : editingExpense.split_type
    : "equal";

  const [title, setTitle] = useState(editingExpense?.title ?? "");
  const [amountInput, setAmountInput] = useState(
    editingExpense ? (editingExpense.amount_cents / 100).toFixed(2) : ""
  );
  const [category, setCategory] = useState<string>(editingExpense?.category ?? "Dining");
  const [paidByMemberId, setPaidByMemberId] = useState(
    editingExpense?.paid_by_member_id ?? members[0]?.id ?? ""
  );
  const [expenseDate, setExpenseDate] = useState(
    () => editingExpense?.expense_date ?? new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState(editingExpense?.notes ?? "");
  const [splitType, setSplitType] = useState<SplitType>(initialSplitType);

  // Equal split selection
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() => {
    if (editingExpense?.splits && editingExpense.splits.length > 0) {
      return editingExpense.splits.map((sp) => sp.member_id);
    }
    return members.map((m) => m.id);
  });

  // Exact split string inputs (major currency units)
  const [exactInputs, setExactInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (editingExpense?.splits) {
      for (const sp of editingExpense.splits) {
        map[sp.member_id] = (sp.share_cents / 100).toFixed(2);
      }
    }
    return map;
  });

  // Percentage split inputs
  const [pctInputs, setPctInputs] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (editingExpense?.splits && editingExpense.split_type === "percentage") {
      for (const sp of editingExpense.splits) {
        if (sp.percentage !== null) {
          initial[sp.member_id] = String(sp.percentage);
        }
      }
      return initial;
    }
    if (members.length > 0) {
      const base = Math.floor(10000 / members.length) / 100;
      let sum = 0;
      members.forEach((m, i) => {
        const val = i === members.length - 1 ? Number((100 - sum).toFixed(2)) : base;
        sum += val;
        initial[m.id] = String(val);
      });
    }
    return initial;
  });

  // Itemized receipt line items + optional pro-rata tip %
  const allMemberIds = members.map((m) => m.id);
  const [lineItems, setLineItems] = useState<DraftLineItem[]>(() => [
    { id: "item-1", label: "Shared Mains", price: "", memberIds: allMemberIds },
    { id: "item-2", label: "Drinks / Wine", price: "", memberIds: allMemberIds.slice(0, Math.max(2, allMemberIds.length - 1)) },
  ]);
  const [tipPercentInput, setTipPercentInput] = useState("10");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const tipPct = Math.max(0, Number.parseFloat(tipPercentInput.replace(",", ".")) || 0);
  const itemizedCalc = splitItemizedCents(
    lineItems.map((it) => ({
      label: it.label,
      amountCents: parseMoneyToCents(it.price) ?? 0,
      memberIds: it.memberIds,
    })),
    tipPct
  );

  const totalCents =
    splitType === "itemized"
      ? itemizedCalc.totalCents
      : (parseMoneyToCents(amountInput) ?? 0);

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

  const memberNameMap = new Map(members.map((m) => [m.id, m.name]));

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

  function addLineItem() {
    setLineItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${prev.length}`,
        label: "",
        price: "",
        memberIds: allMemberIds,
      },
    ]);
  }

  function updateLineItem(id: string, patch: Partial<DraftLineItem>) {
    setLineItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function toggleItemMember(itemId: string, memberId: string) {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.memberIds.includes(memberId);
        return {
          ...item,
          memberIds: exists
            ? item.memberIds.filter((m) => m !== memberId)
            : [...item.memberIds, memberId],
        };
      })
    );
  }

  function removeLineItem(id: string) {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((i) => i.id !== id) : prev));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (totalCents <= 0) {
      setError(
        splitType === "itemized"
          ? "Add at least one bill item with a price and assigned members."
          : "Enter a valid positive amount (e.g. 48.50)."
      );
      return;
    }

    let finalNotes = notes.trim() || null;

    const payload: Record<string, unknown> = {
      title,
      category,
      amountCents: totalCents,
      paidByMemberId,
      splitType,
      expenseDate,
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
    } else if (splitType === "percentage") {
      if (Math.abs(pctDiff) > 0.05) {
        setError(`Percentages must total 100% (remaining: ${pctDiff}%).`);
        return;
      }
      payload.percentageSplits = members.map((m) => ({
        memberId: m.id,
        percentage: Math.max(
          0,
          Number.parseFloat((pctInputs[m.id] || "0").replace(",", ".")) || 0
        ),
      }));
    } else {
      if (itemizedCalc.shares.length === 0) {
        setError("Assign at least one member to a priced line item.");
        return;
      }
      payload.exactSplits = itemizedCalc.shares;
      if (!finalNotes) {
        const itemSummary = lineItems
          .filter((it) => (parseMoneyToCents(it.price) ?? 0) > 0 && it.memberIds.length > 0)
          .map((it) => `${it.label || "Item"} (${it.price})`)
          .join(", ");
        finalNotes = `${itemSummary}${tipPct > 0 ? ` + ${tipPct}% tip` : ""}`.slice(0, 950);
      }
    }

    payload.notes = finalNotes;

    setSaving(true);
    try {
      const endpoint = isEditing
        ? `/api/groups/${groupId}/expenses/${editingExpense!.id}`
        : `/api/groups/${groupId}/expenses`;
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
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
          <h2 className="text-sm font-semibold text-[#F3F5F8]">
            {isEditing ? `Edit Expense — ${editingExpense?.title}` : "Add Group Expense"}
          </h2>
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
                  {splitType === "itemized" ? `Auto Total (${currency})` : `Amount (${currency}) *`}
                </label>
                {splitType === "itemized" ? (
                  <div className="flex h-[34px] items-center rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                    {formatMoney(itemizedCalc.totalCents, currency)}
                  </div>
                ) : (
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
                )}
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
                  {(
                    [
                      { id: "equal", label: "Equal" },
                      { id: "exact", label: "Exact" },
                      { id: "percentage", label: "%" },
                      { id: "itemized", label: "By Items" },
                    ] as { id: SplitType; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setSplitType(mode.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        splitType === mode.id
                          ? "bg-amber-500/15 text-amber-300"
                          : "text-[#7C8594] hover:text-[#CBD5E1]"
                      }`}
                    >
                      {mode.label}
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
                      const pct =
                        Number.parseFloat((pctInputs[m.id] || "0").replace(",", ".")) || 0;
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

              {splitType === "itemized" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B93A1]">
                    <span>List receipt dishes/items &amp; tap who shared each</span>
                    <button
                      type="button"
                      onClick={addLineItem}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/15 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Add Item
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {lineItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[#222831] bg-[#13171D] p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) => updateLineItem(item.id, { label: e.target.value })}
                            placeholder="Dish / item name"
                            className="flex-1 rounded-md border border-[#252B35] bg-[#0D0F12] px-2.5 py-1.5 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.price}
                            onChange={(e) => updateLineItem(item.id, { price: e.target.value })}
                            placeholder="0.00"
                            aria-label="Item price"
                            className="w-24 rounded-md border border-[#252B35] bg-[#0D0F12] px-2.5 py-1.5 text-right font-mono text-xs text-[#F3F5F8] placeholder:text-[#535B68] focus:border-amber-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeLineItem(item.id)}
                            disabled={lineItems.length <= 1}
                            aria-label="Remove item"
                            className="rounded p-1.5 text-[#6B7280] hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {members.map((m) => {
                            const active = item.memberIds.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => toggleItemMember(item.id, m.id)}
                                className={`rounded border px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                                  active
                                    ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                                    : "border-[#252B35] bg-[#0D0F12] text-[#6B7280] hover:text-[#CBD5E1]"
                                }`}
                              >
                                {m.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pro-Rata Tip / Service Charge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#222831] bg-[#13171D] px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#949BA8]">Tip / Tax % (pro-rata):</span>
                      <div className="inline-flex gap-1">
                        {["0", "10", "12", "15"].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setTipPercentInput(preset)}
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                              tipPercentInput === preset
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-[#0D0F12] text-[#7C8594] hover:text-[#CBD5E1]"
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tipPercentInput}
                        onChange={(e) => setTipPercentInput(e.target.value)}
                        aria-label="Custom tip percentage"
                        className="w-14 rounded border border-[#252B35] bg-[#0D0F12] px-2 py-0.5 text-right font-mono text-[11px] text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                      />
                      <span className="font-mono text-[11px] text-[#6B7280]">%</span>
                    </div>
                  </div>

                  {itemizedCalc.totalCents > 0 && (
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#949BA8]">
                        <span>
                          Subtotal {formatMoney(itemizedCalc.subtotalCents, currency)} + Tip{" "}
                          {formatMoney(itemizedCalc.tipCents, currency)}
                        </span>
                        <span className="font-semibold text-emerald-300">
                          Total {formatMoney(itemizedCalc.totalCents, currency)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {itemizedCalc.shares.map((s) => (
                          <span
                            key={s.memberId}
                            className="rounded bg-[#0D0F12] px-2 py-0.5 font-mono text-[10px] text-[#CBD5E1]"
                          >
                            {memberNameMap.get(s.memberId)}: {formatMoney(s.shareCents, currency)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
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
              {saving ? "Saving..." : isEditing ? "Save Changes" : "Add Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
