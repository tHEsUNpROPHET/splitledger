import { ensureSchema, getDb } from "./db";
import { computeGroupLedger } from "./debt-engine";
import type {
  ExpenseRecord,
  ExpenseSplitRecord,
  GroupDetailPayload,
  GroupRecord,
  MemberRecord,
  SettlementRecord,
} from "./types";

async function hydrateGroupPayload(group: GroupRecord): Promise<GroupDetailPayload> {
  const sql = getDb();

  const [rawMembers, rawExpenses, rawSplits, rawSettlements] = await Promise.all([
    sql`
      SELECT id, group_id, name, email, avatar_color, created_at
      FROM sl_members
      WHERE group_id = ${group.id}
      ORDER BY created_at ASC
    `,
    sql`
      SELECT
        id, group_id, paid_by_member_id, title, category, amount_cents, split_type,
        TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date,
        notes, created_at
      FROM sl_expenses
      WHERE group_id = ${group.id}
      ORDER BY expense_date DESC, created_at DESC
    `,
    sql`
      SELECT s.id, s.expense_id, s.member_id, s.share_cents, s.percentage
      FROM sl_expense_splits s
      INNER JOIN sl_expenses e ON e.id = s.expense_id
      WHERE e.group_id = ${group.id}
    `,
    sql`
      SELECT
        id, group_id, from_member_id, to_member_id, amount_cents,
        TO_CHAR(settled_at, 'YYYY-MM-DD') AS settled_at,
        note, created_at
      FROM sl_settlements
      WHERE group_id = ${group.id}
      ORDER BY settled_at DESC, created_at DESC
    `,
  ]);

  const members = rawMembers as MemberRecord[];
  const splits = (rawSplits as { id: string; expense_id: string; member_id: string; share_cents: number; percentage: string | number | null }[]).map(
    (sp) => ({
      ...sp,
      share_cents: Number(sp.share_cents),
      percentage: sp.percentage !== null ? Number(sp.percentage) : null,
    })
  ) as ExpenseSplitRecord[];

  const splitsByExpense = new Map<string, ExpenseSplitRecord[]>();
  for (const sp of splits) {
    const arr = splitsByExpense.get(sp.expense_id) ?? [];
    arr.push(sp);
    splitsByExpense.set(sp.expense_id, arr);
  }

  const expenses = (rawExpenses as ExpenseRecord[]).map((exp) => ({
    ...exp,
    amount_cents: Number(exp.amount_cents),
    splits: splitsByExpense.get(exp.id) ?? [],
  }));

  const settlements = (rawSettlements as SettlementRecord[]).map((st) => ({
    ...st,
    amount_cents: Number(st.amount_cents),
  }));

  const ledger = computeGroupLedger(members, expenses, splits, settlements);

  return {
    group,
    members,
    expenses,
    settlements,
    ledger,
  };
}

export async function loadOwnedGroupDetail(
  groupId: string,
  ownerId: string
): Promise<GroupDetailPayload | null> {
  await ensureSchema();
  const sql = getDb();

  const rows = (await sql`
    SELECT id, owner_id, name, description, currency, share_slug, created_at, updated_at
    FROM sl_groups
    WHERE id = ${groupId} AND owner_id = ${ownerId}
    LIMIT 1
  `) as GroupRecord[];

  if (rows.length === 0) return null;
  return hydrateGroupPayload(rows[0]);
}

export async function loadPublicGroupBySlug(
  shareSlug: string
): Promise<GroupDetailPayload | null> {
  await ensureSchema();
  const sql = getDb();

  const rows = (await sql`
    SELECT id, owner_id, name, description, currency, share_slug, created_at, updated_at
    FROM sl_groups
    WHERE share_slug = ${shareSlug}
    LIMIT 1
  `) as GroupRecord[];

  if (rows.length === 0) return null;
  return hydrateGroupPayload(rows[0]);
}
