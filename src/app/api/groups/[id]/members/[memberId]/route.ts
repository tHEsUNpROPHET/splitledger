import { NextResponse } from "next/server";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id: groupId, memberId } = await context.params;
    await ensureSchema();
    const sql = getDb();

    const owned = (await sql`
      SELECT m.id
      FROM sl_members m
      INNER JOIN sl_groups g ON g.id = m.group_id
      WHERE m.id = ${memberId} AND m.group_id = ${groupId} AND g.owner_id = ${user.id}
      LIMIT 1
    `) as { id: string }[];

    if (owned.length === 0) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    // Prevent corrupting historical ledger if member has expenses, splits, or settlements
    const [paidRows, splitRows, settleRows] = await Promise.all([
      sql`SELECT COUNT(*)::int AS c FROM sl_expenses WHERE paid_by_member_id = ${memberId}`,
      sql`SELECT COUNT(*)::int AS c FROM sl_expense_splits WHERE member_id = ${memberId}`,
      sql`SELECT COUNT(*)::int AS c FROM sl_settlements WHERE from_member_id = ${memberId} OR to_member_id = ${memberId}`,
    ]);

    const refs =
      ((paidRows as { c: number }[])[0]?.c ?? 0) +
      ((splitRows as { c: number }[])[0]?.c ?? 0) +
      ((settleRows as { c: number }[])[0]?.c ?? 0);

    if (refs > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot remove a member who is part of existing expenses or settlements. Delete their entries first.",
        },
        { status: 409 }
      );
    }

    await sql`DELETE FROM sl_members WHERE id = ${memberId} AND group_id = ${groupId}`;
    await sql`UPDATE sl_groups SET updated_at = NOW() WHERE id = ${groupId}`;

    return NextResponse.json({ ok: true, id: memberId });
  } catch (err) {
    console.error("DELETE /api/groups/[id]/members/[memberId] error:", err);
    return NextResponse.json({ error: "Failed to remove member." }, { status: 500 });
  }
}
