"use client";

import { useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type { MemberRecord, SimplifiedTransfer } from "@/lib/types";
import { parseMoneyToCents } from "@/lib/utils";

interface SettleModalProps {
  open: boolean;
  groupId: string;
  currency: string;
  members: MemberRecord[];
  prefillTransfer?: SimplifiedTransfer | null;
  onClose: () => void;
  onSettled: () => Promise<void>;
}

export function SettleModal({
  open,
  groupId,
  currency,
  members,
  prefillTransfer,
  onClose,
  onSettled,
}: SettleModalProps) {
  const [fromMemberId, setFromMemberId] = useState(
    prefillTransfer?.fromMemberId ?? members[0]?.id ?? ""
  );
  const [toMemberId, setToMemberId] = useState(
    prefillTransfer?.toMemberId ?? members[1]?.id ?? members[0]?.id ?? ""
  );
  const [amountInput, setAmountInput] = useState(
    prefillTransfer ? (prefillTransfer.amountCents / 100).toFixed(2) : ""
  );
  const [settledAt, setSettledAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(prefillTransfer ? "Bank / Revolut transfer" : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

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
                Paid By
              </label>
              <select
                id="st-from"
                value={fromMemberId}
                onChange={(e) => setFromMemberId(e.target.value)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-2.5 py-2 text-xs text-rose-300 focus:border-amber-400 focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id} className="text-[#F3F5F8]">
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="pb-2 text-[#6B7280]">
              <ArrowRight className="h-4 w-4" />
            </div>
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
                  <option key={m.id} value={m.id} className="text-[#F3F5F8]">
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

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
