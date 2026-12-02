"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, PieChart } from "lucide-react";
import type { CategoryBreakdown, MemberBalance } from "@/lib/types";
import { formatMoney } from "@/lib/utils";

interface LedgerChartsProps {
  currency: string;
  categories: CategoryBreakdown[];
  balances: MemberBalance[];
}

export function LedgerCharts({ currency, categories, balances }: LedgerChartsProps) {
  const memberChartData = balances.map((b) => ({
    name: b.name,
    Paid: Number((b.paidCents / 100).toFixed(2)),
    Share: Number((b.owedCents / 100).toFixed(2)),
  }));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Category Spend Breakdown */}
      <section className="xl:col-span-5 rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
              <PieChart className="h-3.5 w-3.5 text-amber-400" />
              Spend by Category
            </div>
            <p className="mt-0.5 text-[11px] text-[#7C8594]">
              Share of total group expenses per category
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {categories.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#6B7280]">No expenses recorded yet.</p>
          ) : (
            categories.map((cat) => (
              <div key={cat.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#E2E8F0]">{cat.category}</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">
                      ({cat.count})
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                    <span className="text-[#CBD5E1]">
                      {formatMoney(cat.amountCents, currency)}
                    </span>
                    <span className="w-9 text-right font-semibold text-amber-400">
                      {cat.sharePct}%
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D0F12]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D97706] to-[#FBBF24]"
                    style={{ width: `${Math.max(cat.sharePct, 4)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Paid vs Fair Share Bar Chart */}
      <section className="xl:col-span-7 rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
              <BarChart3 className="h-3.5 w-3.5 text-amber-400" />
              Paid Out-of-Pocket vs. Fair Share ({currency})
            </div>
            <p className="mt-0.5 text-[11px] text-[#7C8594]">
              Compares what each member actually paid against their allocated share
            </p>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-[#8B93A1]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Paid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#475569]" />
              Fair Share
            </span>
          </div>
        </div>

        <div className="mt-4 flex-1 min-h-[240px] w-full">
          {memberChartData.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center text-xs text-[#6B7280]">
              Add members and expenses to visualize contributions.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={memberChartData}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid stroke="#1E242D" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#949BA8", fontSize: 11 }}
                  axisLine={{ stroke: "#232830" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#7C8594", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                  contentStyle={{
                    backgroundColor: "#0D0F12",
                    borderColor: "#252B35",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#F3F5F8",
                  }}
                />
                <Bar dataKey="Paid" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Share" fill="#475569" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
}
