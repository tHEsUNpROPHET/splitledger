import { NextResponse } from "next/server";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; settlementId: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id: groupId, settlementId } = await context.params;
    await ensureSchema();
    const sql = getDb();

    const deleted = (await sql`
      DELETE FROM sl_settlements s
      USING sl_groups g
      WHERE s.group_id = g.id
        AND s.id = ${settlementId}
        AND s.group_id = ${groupId}
        AND g.owner_id = ${user.id}
      RETURNING s.id
    `) as { id: string }[];

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Settlement not found." }, { status: 404 });
    }

    await sql`UPDATE sl_groups SET updated_at = NOW() WHERE id = ${groupId}`;
    return NextResponse.json({ ok: true, id: settlementId });
  } catch (err) {
    console.error("DELETE /api/groups/[id]/settlements/[settlementId] error:", err);
    return NextResponse.json({ error: "Failed to remove settlement." }, { status: 500 });
  }
}
