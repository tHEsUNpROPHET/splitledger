"use client";

import { useState } from "react";
import { AlertTriangle, ArrowLeftRight, X } from "lucide-react";
import type { MemberBalance, MemberRecord, SimplifiedTransfer } from "@/lib/types";
import { formatMoney, parseMoneyToCents } from "@/lib/utils";

interface SettleModalProps {
  open: boolean;
  groupId: string;
  currency: string;
  members: MemberRecord[];
  balances: MemberBalance[];
  transfers: SimplifiedTransfer[];
  prefillTransfer?: SimplifiedTransfer | null;
  onClose: () => void;
  onSettled: () => Promise<void>;
}

export function SettleModal({
  open,
  groupId,
  currency,
  members,
  balances,
  transfers,
  prefillTransfer,
  onClose,
  onSettled,
}: SettleModalProps) {
  const defaultTransfer = prefillTransfer ?? transfers[0] ?? null;

  const [fromMemberId, setFromMemberId] = useState(
    defaultTransfer?.fromMemberId ?? members[0]?.id ?? ""
  );
  const [toMemberId, setToMemberId] = useState(
    defaultTransfer?.toMemberId ?? members[1]?.id ?? members[0]?.id ?? ""
  );
  const [amountInput, setAmountInput] = useState(
    defaultTransfer ? (defaultTransfer.amountCents / 100).toFixed(2) : ""
  );
  const [settledAt, setSettledAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(prefillTransfer ? "Bank / Revolut transfer" : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const balanceMap = new Map(balances.map((b) => [b.memberId, b]));
  const fromBal = balanceMap.get(fromMemberId);
  const toBal = balanceMap.get(toMemberId);
  const enteredCents = parseMoneyToCents(amountInput) ?? 0;

  const matchingTransfer = transfers.find(
    (t) => t.fromMemberId === fromMemberId && t.toMemberId === toMemberId
  );
  const reverseTransfer = transfers.find(
    (t) => t.fromMemberId === toMemberId && t.toMemberId === fromMemberId
  );

  // Detect backwards direction (creditor paying debtor) or overpayment
  const isBackwards =
    Boolean(reverseTransfer) ||
    (fromBal !== undefined && toBal !== undefined && fromBal.netCents >= 0 && toBal.netCents < 0);
  const fromOwesCents = fromBal && fromBal.netCents < 0 ? -fromBal.netCents : 0;
  const isOverpayment =
    !isBackwards && fromOwesCents > 0 && enteredCents > fromOwesCents;

  function handleSwap() {
    const prevFrom = fromMemberId;
    const prevTo = toMemberId;
    setFromMemberId(prevTo);
    setToMemberId(prevFrom);
    const rev = transfers.find(
      (t) => t.fromMemberId === prevTo && t.toMemberId === prevFrom
    );
    if (rev) {
      setAmountInput((rev.amountCents / 100).toFixed(2));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const amountCents = parseMoneyToCents(amountInput);
    if (!amountCents || amountCents <= 0) {
      setError("Enter a valid positive settlement amount.");
      return;
    }
    if (fromMemberId === toMemberId) {
      setError("Sender and recipient must be different members.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/settlements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromMemberId,
          toMemberId,
          amountCents,
          settledAt,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not record settlement.");
        return;
      }

      await onSettled();
      onClose();
    } catch {
      setError("Network error while saving settlement.");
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
        className="w-full max-w-md rounded-xl border border-[#232830] bg-[#13171D] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#222831] pb-4">
          <h2 className="text-sm font-semibold text-[#F3F5F8]">Record Settlement Payment</h2>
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <label htmlFor="st-from" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Paid By (Sender)
              </label>
              <select
                id="st-from"
                value={fromMemberId}
                onChange={(e) => setFromMemberId(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-2.5 py-2 text-xs text-rose-300 focus:border-amber-400 focus:outline-none"
              >
                {members.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    disabled={m.id === toMemberId}
                    className="bg-[#13171D] text-[#F3F5F8] disabled:text-[#4B5563]"
                  >
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleSwap}
              title="Swap sender and recipient"
              aria-label="Swap sender and recipient"
              className="mb-0.5 rounded-lg border border-[#252B35] bg-[#0D0F12] p-2 text-[#949BA8] transition hover:border-amber-400/40 hover:text-amber-300 cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <div>
              <label htmlFor="st-to" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Received By
              </label>
              <select
                id="st-to"
                value={toMemberId}
                onChange={(e) => setToMemberId(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-2.5 py-2 text-xs text-emerald-300 focus:border-amber-400 focus:outline-none"
              >
                {members.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    disabled={m.id === fromMemberId}
                    className="bg-[#13171D] text-[#F3F5F8] disabled:text-[#4B5563]"
                  >
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Direction / Balance Guard */}
          {isBackwards && fromBal && toBal && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11px] text-amber-200 space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  <strong>Direction check:</strong> {fromBal.name} is currently owed{" "}
                  <span className="font-mono">{formatMoney(fromBal.netCents, currency, true)}</span>{" "}
                  while {toBal.name} owes{" "}
                  <span className="font-mono">{formatMoney(Math.abs(toBal.netCents), currency)}</span>.
                  Recording {fromBal.name} → {toBal.name} will increase {toBal.name}&apos;s debt.
                </span>
              </div>
              <button
                type="button"
                onClick={handleSwap}
                className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-medium text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                Swap to {toBal.name} → {fromBal.name}
              </button>
            </div>
          )}

          {!isBackwards && matchingTransfer && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/8 px-3 py-2 text-[11px] text-emerald-300">
              <span>
                Suggested transfer: <strong className="font-mono">{formatMoney(matchingTransfer.amountCents, currency)}</strong>
              </span>
              <button
                type="button"
                onClick={() => setAmountInput((matchingTransfer.amountCents / 100).toFixed(2))}
                className="underline hover:text-emerald-200 cursor-pointer"
              >
                Use exact
              </button>
            </div>
          )}

          {isOverpayment && fromBal && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {fromBal.name} only owes{" "}
                <span className="font-mono">{formatMoney(fromOwesCents, currency)}</span>. Recording{" "}
                <span className="font-mono">{formatMoney(enteredCents, currency)}</span> will create a{" "}
                <span className="font-mono">
                  {formatMoney(enteredCents - fromOwesCents, currency)}
                </span>{" "}
                credit balance in {fromBal.name}&apos;s favor.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="st-amount" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Amount ({currency}) *
              </label>
              <input
                id="st-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="85.00"
                required
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="st-date" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Date
              </label>
              <input
                id="st-date"
                type="date"
                value={settledAt}
                onChange={(e) => setSettledAt(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="st-note" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
              Payment Reference / Note
            </label>
            <input
              id="st-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="BLIK / SEPA / Revolut / Cash"
              className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#222831] pt-4">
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
              className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-semibold text-[#042116] transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Recording..." : "Record Settlement"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
