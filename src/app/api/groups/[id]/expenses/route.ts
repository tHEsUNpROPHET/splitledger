import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { generateId, getClientIp } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { splitEqualCents, splitPercentageCents } from "@/lib/debt-engine";
import type { ExpenseRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "Expense title is required.").max(140),
  category: z.string().trim().min(1).max(40).optional(),
  amountCents: z.number().int().min(1, "Amount must be greater than zero.").max(100_000_000),
  paidByMemberId: z.string().trim().min(1, "Select who paid."),
  splitType: z.enum(["equal", "exact", "percentage", "itemized"]),
  expenseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format.")
    .optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  participantIds: z.array(z.string().trim().min(1)).optional(),
  exactSplits: z
    .array(
      z.object({
        memberId: z.string().trim().min(1),
        shareCents: z.number().int().min(0),
      })
    )
    .optional(),
  percentageSplits: z
    .array(
      z.object({
        memberId: z.string().trim().min(1),
        percentage: z.number().min(0).max(100),
      })
    )
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`sl-expense:${ip}`, 40, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rl.resetSeconds) } }
      );
    }

    const { id: groupId } = await context.params;
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid expense payload." },
        { status: 400 }
      );
    }

    await ensureSchema();
    const sql = getDb();

    const owned = (await sql`
      SELECT id FROM sl_groups WHERE id = ${groupId} AND owner_id = ${user.id} LIMIT 1
    `) as { id: string }[];
    if (owned.length === 0) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }

    const groupMembers = (await sql`
      SELECT id FROM sl_members WHERE group_id = ${groupId}
    `) as { id: string }[];
    const validMemberIds = new Set(groupMembers.map((m) => m.id));

    if (!validMemberIds.has(parsed.data.paidByMemberId)) {
      return NextResponse.json({ error: "Payer is not a member of this group." }, { status: 400 });
    }

    const { amountCents, splitType } = parsed.data;
    let finalSplits: { memberId: string; shareCents: number; percentage: number | null }[] = [];

    if (splitType === "equal") {
      const targetIds = (parsed.data.participantIds ?? []).filter((id) => validMemberIds.has(id));
      if (targetIds.length === 0) {
        return NextResponse.json(
          { error: "Select at least one group member to split with." },
          { status: 400 }
        );
      }
      finalSplits = splitEqualCents(amountCents, targetIds);
    } else if (splitType === "exact" || splitType === "itemized") {
      const entries = (parsed.data.exactSplits ?? []).filter(
        (s) => validMemberIds.has(s.memberId) && s.shareCents > 0
      );
      const sumCents = entries.reduce((acc, s) => acc + s.shareCents, 0);
      if (entries.length === 0 || sumCents !== amountCents) {
        return NextResponse.json(
          {
            error: `Split shares must sum to the exact expense total (difference: ${((amountCents - sumCents) / 100).toFixed(2)}).`,
          },
          { status: 400 }
        );
      }
      finalSplits = entries.map((e) => ({
        memberId: e.memberId,
        shareCents: e.shareCents,
        percentage: null,
      }));
    } else {
      const entries = (parsed.data.percentageSplits ?? []).filter(
        (s) => validMemberIds.has(s.memberId) && s.percentage > 0
      );
      const sumPct = entries.reduce((acc, s) => acc + s.percentage, 0);
      if (entries.length === 0 || Math.abs(sumPct - 100) > 0.05) {
        return NextResponse.json(
          { error: `Percentage splits must add up to 100% (currently ${sumPct.toFixed(2)}%).` },
          { status: 400 }
        );
      }
      finalSplits = splitPercentageCents(amountCents, entries);
    }

    const expenseId = generateId("exp");
    const expenseDate = parsed.data.expenseDate || new Date().toISOString().slice(0, 10);

    const inserted = (await sql`
      INSERT INTO sl_expenses (
        id, group_id, paid_by_member_id, title, category, amount_cents, split_type, expense_date, notes
      )
      VALUES (
        ${expenseId},
        ${groupId},
        ${parsed.data.paidByMemberId},
        ${parsed.data.title},
        ${parsed.data.category || "Other"},
        ${amountCents},
        ${splitType},
        ${expenseDate},
        ${parsed.data.notes || null}
      )
      RETURNING
        id, group_id, paid_by_member_id, title, category, amount_cents, split_type,
        TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date,
        notes, created_at
    `) as ExpenseRecord[];

    for (const sp of finalSplits) {
      await sql`
        INSERT INTO sl_expense_splits (id, expense_id, member_id, share_cents, percentage)
        VALUES (${generateId("spl")}, ${expenseId}, ${sp.memberId}, ${sp.shareCents}, ${sp.percentage})
      `;
    }

    await sql`UPDATE sl_groups SET updated_at = NOW() WHERE id = ${groupId}`;

    return NextResponse.json({ expense: inserted[0], splits: finalSplits }, { status: 201 });
  } catch (err) {
    console.error("POST /api/groups/[id]/expenses error:", err);
    return NextResponse.json({ error: "Failed to record expense." }, { status: 500 });
  }
}
