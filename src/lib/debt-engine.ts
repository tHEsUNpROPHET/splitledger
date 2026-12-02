import type {
  CategoryBreakdown,
  ExpenseRecord,
  ExpenseSplitRecord,
  LedgerAnalytics,
  MemberBalance,
  MemberRecord,
  SettlementRecord,
  SimplifiedTransfer,
} from "./types";

/**
 * Exact integer-cents equal split with deterministic fair-penny distribution.
 * Invariant: sum(result.shareCents) === totalCents.
 */
export function splitEqualCents(
  totalCents: number,
  memberIds: string[]
): { memberId: string; shareCents: number; percentage: number }[] {
  const uniqueIds = Array.from(new Set(memberIds));
  if (uniqueIds.length === 0) return [];
  const n = uniqueIds.length;
  const base = Math.floor(totalCents / n);
  const remainder = totalCents - base * n;
  const equalPct = Math.round((10000 / n)) / 100;

  return uniqueIds.map((memberId, idx) => ({
    memberId,
    shareCents: base + (idx < remainder ? 1 : 0),
    percentage: equalPct,
  }));
}

/**
 * Exact integer-cents percentage split using Largest Remainder (Hamilton) method.
 * Invariant: sum(result.shareCents) === totalCents even for repeating decimals like 33.33%.
 */
export function splitPercentageCents(
  totalCents: number,
  entries: { memberId: string; percentage: number }[]
): { memberId: string; shareCents: number; percentage: number }[] {
  if (entries.length === 0) return [];
  const exact = entries.map((e, idx) => {
    const raw = (totalCents * e.percentage) / 100;
    const floored = Math.floor(raw);
    return {
      idx,
      memberId: e.memberId,
      percentage: e.percentage,
      floored,
      fraction: raw - floored,
    };
  });

  const floorSum = exact.reduce((acc, item) => acc + item.floored, 0);
  const remaining = totalCents - floorSum;

  const sortedByFraction = [...exact].sort(
    (a, b) => b.fraction - a.fraction || a.idx - b.idx
  );

  const bonus = new Set<number>();
  for (let i = 0; i < remaining; i++) {
    bonus.add(sortedByFraction[i % sortedByFraction.length].idx);
  }

  return exact.map((item) => ({
    memberId: item.memberId,
    shareCents: item.floored + (bonus.has(item.idx) ? 1 : 0),
    percentage: item.percentage,
  }));
}

export interface BillLineItem {
  label: string;
  amountCents: number;
  memberIds: string[];
}

/**
 * Splits itemized restaurant/receipt line items among checked participants,
 * then distributes optional tip/tax pro-rata using Largest Remainder (Hamilton) rounding.
 * Invariant: sum(shares.shareCents) === subtotalCents + tipCents.
 */
export function splitItemizedCents(
  items: BillLineItem[],
  tipPercent = 0
): {
  subtotalCents: number;
  tipCents: number;
  totalCents: number;
  shares: { memberId: string; shareCents: number }[];
} {
  const memberSubtotals = new Map<string, number>();
  let subtotalCents = 0;

  for (const item of items) {
    if (item.amountCents <= 0 || item.memberIds.length === 0) continue;
    subtotalCents += item.amountCents;
    const itemSplits = splitEqualCents(item.amountCents, item.memberIds);
    for (const sp of itemSplits) {
      memberSubtotals.set(
        sp.memberId,
        (memberSubtotals.get(sp.memberId) ?? 0) + sp.shareCents
      );
    }
  }

  const safeTipPct = Number.isFinite(tipPercent) && tipPercent > 0 ? tipPercent : 0;
  const tipCents = Math.round((subtotalCents * safeTipPct) / 100);
  const totalCents = subtotalCents + tipCents;

  if (subtotalCents === 0) {
    return { subtotalCents: 0, tipCents: 0, totalCents: 0, shares: [] };
  }

  const entries = Array.from(memberSubtotals.entries()).map(([memberId, sub], idx) => {
    const rawTip = (tipCents * sub) / subtotalCents;
    const flooredTip = Math.floor(rawTip);
    return {
      idx,
      memberId,
      sub,
      flooredTip,
      fraction: rawTip - flooredTip,
    };
  });

  const allocatedTip = entries.reduce((acc, e) => acc + e.flooredTip, 0);
  const remTip = tipCents - allocatedTip;
  const sorted = [...entries].sort((a, b) => b.fraction - a.fraction || a.idx - b.idx);
  const bonusIdx = new Set<number>();
  for (let i = 0; i < remTip; i++) {
    bonusIdx.add(sorted[i % sorted.length].idx);
  }

  const shares = entries.map((e) => ({
    memberId: e.memberId,
    shareCents: e.sub + e.flooredTip + (bonusIdx.has(e.idx) ? 1 : 0),
  }));

  return { subtotalCents, tipCents, totalCents, shares };
}

/**
 * Computes net integer-cents balances, counts raw pairwise IOU edges before
 * simplification, and executes the greedy min-cash-flow debt simplification algorithm.
 */
export function computeGroupLedger(
  members: MemberRecord[],
  expenses: ExpenseRecord[],
  splits: ExpenseSplitRecord[],
  settlements: SettlementRecord[]
): LedgerAnalytics {
  const memberMap = new Map<string, MemberRecord>();
  const balanceMap = new Map<string, MemberBalance>();

  for (const m of members) {
    memberMap.set(m.id, m);
    balanceMap.set(m.id, {
      memberId: m.id,
      name: m.name,
      email: m.email,
      avatarColor: m.avatar_color,
      paidCents: 0,
      owedCents: 0,
      settledOutCents: 0,
      settledInCents: 0,
      netCents: 0,
    });
  }

  const splitsByExpense = new Map<string, ExpenseSplitRecord[]>();
  for (const sp of splits) {
    const arr = splitsByExpense.get(sp.expense_id) ?? [];
    arr.push(sp);
    splitsByExpense.set(sp.expense_id, arr);
  }

  // Track raw pairwise net IOUs (before multi-party debt simplification)
  // Key: sorted pair "a|b" -> positive means a owes b, negative means b owes a
  const pairwise = new Map<string, number>();
  const addPairwiseDebt = (fromId: string, toId: string, cents: number) => {
    if (fromId === toId || cents === 0) return;
    if (fromId < toId) {
      const k = `${fromId}|${toId}`;
      pairwise.set(k, (pairwise.get(k) ?? 0) + cents);
    } else {
      const k = `${toId}|${fromId}`;
      pairwise.set(k, (pairwise.get(k) ?? 0) - cents);
    }
  };

  let totalSpendCents = 0;
  const catMap = new Map<string, { amountCents: number; count: number }>();

  for (const exp of expenses) {
    totalSpendCents += exp.amount_cents;

    const cat = exp.category || "Other";
    const catEntry = catMap.get(cat) ?? { amountCents: 0, count: 0 };
    catEntry.amountCents += exp.amount_cents;
    catEntry.count += 1;
    catMap.set(cat, catEntry);

    const payerBal = balanceMap.get(exp.paid_by_member_id);
    if (payerBal) {
      payerBal.paidCents += exp.amount_cents;
    }

    const expSplits = splitsByExpense.get(exp.id) ?? [];
    for (const sp of expSplits) {
      const memberBal = balanceMap.get(sp.member_id);
      if (memberBal) {
        memberBal.owedCents += sp.share_cents;
      }
      if (sp.member_id !== exp.paid_by_member_id) {
        addPairwiseDebt(sp.member_id, exp.paid_by_member_id, sp.share_cents);
      }
    }
  }

  let totalSettledCents = 0;
  for (const st of settlements) {
    totalSettledCents += st.amount_cents;
    const fromBal = balanceMap.get(st.from_member_id);
    const toBal = balanceMap.get(st.to_member_id);
    if (fromBal) fromBal.settledOutCents += st.amount_cents;
    if (toBal) toBal.settledInCents += st.amount_cents;
    // Settlement reduces debt from `from_member_id` to `to_member_id`
    addPairwiseDebt(st.to_member_id, st.from_member_id, st.amount_cents);
  }

  const balances: MemberBalance[] = [];
  let outstandingDebtCents = 0;

  for (const bal of balanceMap.values()) {
    bal.netCents =
      bal.paidCents - bal.owedCents + bal.settledOutCents - bal.settledInCents;
    if (bal.netCents > 0) {
      outstandingDebtCents += bal.netCents;
    }
    balances.push(bal);
  }

  balances.sort((a, b) => b.netCents - a.netCents || a.name.localeCompare(b.name));

  // Build raw pairwise IOU edges remaining before multi-party simplification
  const rawTransfers: SimplifiedTransfer[] = [];
  for (const [pairKey, net] of pairwise.entries()) {
    if (net === 0) continue;
    const [aId, bId] = pairKey.split("|");
    const fromId = net > 0 ? aId : bId;
    const toId = net > 0 ? bId : aId;
    const amountCents = Math.abs(net);
    rawTransfers.push({
      fromMemberId: fromId,
      fromName: memberMap.get(fromId)?.name ?? "Member",
      toMemberId: toId,
      toName: memberMap.get(toId)?.name ?? "Member",
      amountCents,
    });
  }
  rawTransfers.sort((a, b) => b.amountCents - a.amountCents);
  const rawPairwiseEdges = rawTransfers.length;

  // Greedy Min-Cash-Flow Debt Simplification
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: b.netCents }))
    .sort((a, b) => b.amount - a.amount);

  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: -b.netCents }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SimplifiedTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const cred = creditors[0];
    const debt = debtors[0];
    const transferAmount = Math.min(cred.amount, debt.amount);

    if (transferAmount > 0) {
      transfers.push({
        fromMemberId: debt.memberId,
        fromName: debt.name,
        toMemberId: cred.memberId,
        toName: cred.name,
        amountCents: transferAmount,
      });
    }

    cred.amount -= transferAmount;
    debt.amount -= transferAmount;

    if (cred.amount === 0) creditors.shift();
    if (debt.amount === 0) debtors.shift();
  }

  const simplifiedTransferCount = transfers.length;
  const effectiveRawEdges = Math.max(rawPairwiseEdges, simplifiedTransferCount);
  const transfersSaved = Math.max(0, effectiveRawEdges - simplifiedTransferCount);
  const transferReductionPct =
    effectiveRawEdges > 0
      ? Math.round((transfersSaved / effectiveRawEdges) * 100)
      : 0;

  const categories: CategoryBreakdown[] = Array.from(catMap.entries())
    .map(([category, stats]) => ({
      category,
      amountCents: stats.amountCents,
      count: stats.count,
      sharePct:
        totalSpendCents > 0
          ? Math.round((stats.amountCents / totalSpendCents) * 100)
          : 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  return {
    totalSpendCents,
    totalSettledCents,
    outstandingDebtCents,
    rawPairwiseEdges: effectiveRawEdges,
    simplifiedTransferCount,
    transfersSaved,
    transferReductionPct,
    isAllSettled: simplifiedTransferCount === 0,
    balances,
    rawTransfers,
    transfers,
    categories,
  };
}
