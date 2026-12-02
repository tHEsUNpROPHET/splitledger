import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, Shuffle, Split, Users } from "lucide-react";
import { loadPublicGroupBySlug } from "@/lib/group-loader";
import { formatMoney } from "@/lib/utils";
import { DebtGraphVisualizer } from "@/components/DebtGraphVisualizer";

export const dynamic = "force-dynamic";

export default async function PublicGroupSummaryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await loadPublicGroupBySlug(slug);

  if (!detail) {
    notFound();
  }

  const { group, members, expenses, ledger } = detail;
  const currency = group.currency;
  const memberMap = new Map(members.map((m) => [m.id, m.name]));

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0F12] text-[#F3F5F8]">
      <header className="border-b border-[#232830] bg-[#0A0C0F]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/12 text-amber-400">
              <Split className="h-3.5 w-3.5" />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#F3F5F8]">
              SplitLedger
            </span>
          </Link>
          <span className="rounded-md border border-[#232830] bg-[#13171D] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#949BA8]">
            Read-Only Group Summary
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#F3F5F8]">
                {group.name}
              </h1>
              <span className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                {currency}
              </span>
            </div>
            {group.description && (
              <p className="mt-1 text-xs sm:text-sm text-[#8B93A1]">{group.description}</p>
            )}
          </div>
          <Link
            href="/"
            className="rounded-lg border border-[#252B35] bg-[#13171D] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:border-amber-400/40 hover:text-amber-300"
          >
            Open SplitLedger →
          </Link>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 overflow-hidden rounded-xl border border-[#232830] bg-[#13171D]">
          <div className="p-4">
            <div className="text-[11px] text-[#8B93A1]">Total Spend</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F3F5F8]">
              {formatMoney(ledger.totalSpendCents, currency)}
            </div>
          </div>
          <div className="border-l border-[#222831] p-4">
            <div className="text-[11px] text-[#8B93A1]">Outstanding</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F3F5F8]">
              {formatMoney(ledger.outstandingDebtCents, currency)}
            </div>
          </div>
          <div className="border-t sm:border-t-0 sm:border-l border-[#222831] p-4">
            <div className="text-[11px] text-[#8B93A1]">Members</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F3F5F8]">
              {members.length}
            </div>
          </div>
          <div className="border-t border-l sm:border-t-0 border-[#222831] p-4">
            <div className="text-[11px] text-[#8B93A1]">Optimal Transfers</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-amber-300">
              {ledger.simplifiedTransferCount}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Optimal Transfers */}
          <section className="lg:col-span-6 rounded-xl border border-[#232830] bg-[#13171D] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
                <Shuffle className="h-3.5 w-3.5 text-amber-400" />
                Settlement Plan
              </span>
              {ledger.transfersSaved > 0 && (
                <span className="font-mono text-[10px] text-amber-300">
                  {ledger.rawPairwiseEdges} IOUs → {ledger.simplifiedTransferCount} transfers
                </span>
              )}
            </div>

            {ledger.isAllSettled ? (
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-5 text-center text-xs text-emerald-300">
                <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5" />
                All balances are settled!
              </div>
            ) : (
              <div className="space-y-2">
                {ledger.transfers.map((tr) => (
                  <div
                    key={`${tr.fromMemberId}-${tr.toMemberId}`}
                    className="flex items-center justify-between rounded-lg border border-[#222831] bg-[#0D0F12] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-rose-300">{tr.fromName}</span>
                      <ArrowRight className="h-3 w-3 text-[#6B7280]" />
                      <span className="font-medium text-emerald-300">{tr.toName}</span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-[#F3F5F8]">
                      {formatMoney(tr.amountCents, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Balances */}
          <section className="lg:col-span-6 rounded-xl border border-[#232830] bg-[#13171D] p-5 space-y-3">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
              <Users className="h-3.5 w-3.5 text-amber-400" />
              Net Member Balances
            </span>
            <div className="divide-y divide-[#1D222B]">
              {ledger.balances.map((b) => (
                <div key={b.memberId} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-medium text-[#F3F5F8]">{b.name}</div>
                    <div className="font-mono text-[10px] text-[#6B7280]">
                      Paid {formatMoney(b.paidCents, currency)} · Share{" "}
                      {formatMoney(b.owedCents, currency)}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      b.netCents === 0
                        ? "text-[#8B93A1]"
                        : b.netCents > 0
                          ? "text-emerald-400"
                          : "text-rose-300"
                    }`}
                  >
                    {formatMoney(b.netCents, currency, true)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <DebtGraphVisualizer
          currency={currency}
          balances={ledger.balances}
          rawTransfers={ledger.rawTransfers}
          simplifiedTransfers={ledger.transfers}
          transferReductionPct={ledger.transferReductionPct}
        />

        {/* Expense Ledger */}
        <section className="rounded-xl border border-[#232830] bg-[#13171D] overflow-hidden">
          <div className="border-b border-[#222831] px-5 py-3.5 text-xs font-semibold text-[#F3F5F8]">
            Expense Ledger ({expenses.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#222831] bg-[#10141A] text-[11px] text-[#7C8594]">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Expense</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Paid By</th>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 pl-3 pr-5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D222B]">
                {expenses.map((exp) => (
                  <tr key={exp.id}>
                    <td className="py-3 pl-5 pr-3 font-medium text-[#F3F5F8]">{exp.title}</td>
                    <td className="py-3 px-3 text-amber-300">{exp.category}</td>
                    <td className="py-3 px-3 text-[#CBD5E1]">
                      {memberMap.get(exp.paid_by_member_id) ?? "Unknown"}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[#8B93A1]">
                      {exp.expense_date}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono font-semibold tabular-nums text-[#F3F5F8]">
                      {formatMoney(exp.amount_cents, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1D222B] bg-[#0A0C0F]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 text-xs text-[#6B7280] sm:px-6">
          <span>SplitLedger · Built by Wojciech Kozłowski</span>
          <span className="font-mono text-[10px]">Integer-Cents Min-Cash-Flow Ledger</span>
        </div>
      </footer>
    </div>
  );
}
