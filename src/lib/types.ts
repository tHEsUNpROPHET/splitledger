export type SplitType = "equal" | "exact" | "percentage" | "itemized";

export const EXPENSE_CATEGORIES = [
  "Lodging",
  "Dining",
  "Transit",
  "Groceries",
  "Activities",
  "Utilities",
  "Supplies",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CURRENCIES = ["EUR", "PLN", "USD", "GBP"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const MEMBER_AVATAR_COLORS = [
  "bg-amber-500/20 text-amber-300 border-amber-500/30",
  "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  "bg-sky-500/20 text-sky-300 border-sky-500/30",
  "bg-rose-500/20 text-rose-300 border-rose-500/30",
  "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
  "bg-orange-500/20 text-orange-300 border-orange-500/30",
];

export interface GroupRecord {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  currency: string;
  share_slug: string;
  created_at: string;
  updated_at: string;
  member_count?: number;
  expense_count?: number;
  total_spend_cents?: number;
}

export interface MemberRecord {
  id: string;
  group_id: string;
  name: string;
  email: string | null;
  avatar_color: string;
  created_at: string;
}

export interface ExpenseSplitRecord {
  id: string;
  expense_id: string;
  member_id: string;
  share_cents: number;
  percentage: number | null;
}

export interface ExpenseRecord {
  id: string;
  group_id: string;
  paid_by_member_id: string;
  title: string;
  category: string;
  amount_cents: number;
  split_type: SplitType;
  expense_date: string;
  notes: string | null;
  created_at: string;
  splits?: ExpenseSplitRecord[];
}

export interface SettlementRecord {
  id: string;
  group_id: string;
  from_member_id: string;
  to_member_id: string;
  amount_cents: number;
  settled_at: string;
  note: string | null;
  created_at: string;
}

export interface MemberBalance {
  memberId: string;
  name: string;
  email: string | null;
  avatarColor: string;
  paidCents: number;
  owedCents: number;
  settledOutCents: number;
  settledInCents: number;
  netCents: number;
}

export interface SimplifiedTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountCents: number;
}

export interface CategoryBreakdown {
  category: string;
  amountCents: number;
  count: number;
  sharePct: number;
}

export interface LedgerAnalytics {
  totalSpendCents: number;
  totalSettledCents: number;
  outstandingDebtCents: number;
  rawPairwiseEdges: number;
  simplifiedTransferCount: number;
  transfersSaved: number;
  transferReductionPct: number;
  isAllSettled: boolean;
  balances: MemberBalance[];
  rawTransfers: SimplifiedTransfer[];
  transfers: SimplifiedTransfer[];
  categories: CategoryBreakdown[];
}

export interface GroupDetailPayload {
  group: GroupRecord;
  members: MemberRecord[];
  expenses: ExpenseRecord[];
  settlements: SettlementRecord[];
  ledger: LedgerAnalytics;
}
