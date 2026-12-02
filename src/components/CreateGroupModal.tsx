"use client";

import { useState } from "react";
import { Users, X } from "lucide-react";
import { CURRENCIES, type CurrencyCode, type GroupRecord } from "@/lib/types";

interface CreateGroupModalProps {
  open: boolean;
  defaultOwnerName: string;
  onClose: () => void;
  onCreated: (group: GroupRecord) => Promise<void>;
}

export function CreateGroupModal({
  open,
  defaultOwnerName,
  onClose,
  onCreated,
}: CreateGroupModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("EUR");
  const [membersRaw, setMembersRaw] = useState(`${defaultOwnerName}, `);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const parsedMembers = Array.from(
    new Set(
      membersRaw
        .split(/[,\n]+/)
        .map((m) => m.trim())
        .filter(Boolean)
    )
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (parsedMembers.length < 2) {
      setError("Add at least 2 group members separated by commas.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description.trim() || null,
          currency,
          members: parsedMembers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create group.");
        return;
      }

      await onCreated(data.group);
      onClose();
    } catch {
      setError("Network error while creating group.");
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
        className="w-full max-w-lg rounded-xl border border-[#232830] bg-[#13171D] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#222831] pb-4">
          <h2 className="text-sm font-semibold text-[#F3F5F8]">Create Expense Group</h2>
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="cg-name" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Group Name *
              </label>
              <input
                id="cg-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dolomites Ski Weekend"
                required
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cg-currency" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
                Currency
              </label>
              <select
                id="cg-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="cg-desc" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
              Description
            </label>
            <input
              id="cg-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cabin rental, ski passes, groceries, and carpool fuel"
              className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cg-members" className="mb-1.5 block text-xs font-medium text-[#949BA8]">
              Members (comma-separated, at least 2) *
            </label>
            <textarea
              id="cg-members"
              value={membersRaw}
              onChange={(e) => setMembersRaw(e.target.value)}
              rows={2}
              placeholder="Alex, Maya, Lucas, Elena"
              className="w-full rounded-lg border border-[#252B35] bg-[#0D0F12] px-3 py-2 text-xs text-[#F3F5F8] placeholder:text-[#6B7280] focus:border-amber-400 focus:outline-none"
            />
            {parsedMembers.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Users className="h-3 w-3 text-[#6B7280]" />
                {parsedMembers.map((m) => (
                  <span
                    key={m}
                    className="rounded border border-[#252B35] bg-[#0D0F12] px-2 py-0.5 font-mono text-[10px] text-[#CBD5E1]"
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}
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
              className="rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-5 py-2 text-xs font-semibold text-[#1A1002] transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Creating..." : "Create Group"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
