import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { loadOwnedGroupDetail } from "@/lib/group-loader";
import { CURRENCIES, type GroupRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  currency: z.enum(CURRENCIES).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const detail = await loadOwnedGroupDetail(id, user.id);
    if (!detail) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }

    return NextResponse.json(detail);
  } catch (err) {
    console.error("GET /api/groups/[id] error:", err);
    return NextResponse.json({ error: "Failed to load group ledger." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid group update." },
        { status: 400 }
      );
    }

    await ensureSchema();
    const sql = getDb();

    const existing = (await sql`
      SELECT id, owner_id, name, description, currency, share_slug, created_at, updated_at
      FROM sl_groups
      WHERE id = ${id} AND owner_id = ${user.id}
      LIMIT 1
    `) as GroupRecord[];

    if (existing.length === 0) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }

    const cur = existing[0];
    const updated = (await sql`
      UPDATE sl_groups
      SET
        name = ${parsed.data.name ?? cur.name},
        description = ${parsed.data.description !== undefined ? parsed.data.description || null : cur.description},
        currency = ${parsed.data.currency ?? cur.currency},
        updated_at = NOW()
      WHERE id = ${id} AND owner_id = ${user.id}
      RETURNING id, owner_id, name, description, currency, share_slug, created_at, updated_at
    `) as GroupRecord[];

    return NextResponse.json({ group: updated[0] });
  } catch (err) {
    console.error("PATCH /api/groups/[id] error:", err);
    return NextResponse.json({ error: "Failed to update group." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    await ensureSchema();
    const sql = getDb();

    const deleted = (await sql`
      DELETE FROM sl_groups
      WHERE id = ${id} AND owner_id = ${user.id}
      RETURNING id
    `) as { id: string }[];

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("DELETE /api/groups/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete group." }, { status: 500 });
  }
}
