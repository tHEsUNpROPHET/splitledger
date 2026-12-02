import { NextResponse } from "next/server";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; expenseId: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id: groupId, expenseId } = await context.params;
    await ensureSchema();
    const sql = getDb();

    const deleted = (await sql`
      DELETE FROM sl_expenses e
      USING sl_groups g
      WHERE e.group_id = g.id
        AND e.id = ${expenseId}
        AND e.group_id = ${groupId}
        AND g.owner_id = ${user.id}
      RETURNING e.id
    `) as { id: string }[];

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    await sql`UPDATE sl_groups SET updated_at = NOW() WHERE id = ${groupId}`;
    return NextResponse.json({ ok: true, id: expenseId });
  } catch (err) {
    console.error("DELETE /api/groups/[id]/expenses/[expenseId] error:", err);
    return NextResponse.json({ error: "Failed to delete expense." }, { status: 500 });
  }
}
