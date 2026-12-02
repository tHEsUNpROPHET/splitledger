import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import type { SettlementRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const createSettlementSchema = z.object({
  fromMemberId: z.string().trim().min(1, "Select who paid."),
  toMemberId: z.string().trim().min(1, "Select who received the payment."),
  amountCents: z.number().int().min(1, "Amount must be greater than zero.").max(100_000_000),
  settledAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date.")
    .optional(),
  note: z.string().trim().max(300).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id: groupId } = await context.params;
    const body = await request.json();
    const parsed = createSettlementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settlement input." },
        { status: 400 }
      );
    }

    if (parsed.data.fromMemberId === parsed.data.toMemberId) {
      return NextResponse.json(
        { error: "Sender and recipient must be different group members." },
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

    const members = (await sql`
      SELECT id FROM sl_members
      WHERE group_id = ${groupId}
        AND id IN (${parsed.data.fromMemberId}, ${parsed.data.toMemberId})
    `) as { id: string }[];

    if (members.length !== 2) {
      return NextResponse.json(
        { error: "Both members must belong to this group." },
        { status: 400 }
      );
    }

    const settlementId = generateId("stl");
    const settledAt = parsed.data.settledAt || new Date().toISOString().slice(0, 10);

    const inserted = (await sql`
      INSERT INTO sl_settlements (
        id, group_id, from_member_id, to_member_id, amount_cents, settled_at, note
      )
      VALUES (
        ${settlementId},
        ${groupId},
        ${parsed.data.fromMemberId},
        ${parsed.data.toMemberId},
        ${parsed.data.amountCents},
        ${settledAt},
        ${parsed.data.note || null}
      )
      RETURNING
        id, group_id, from_member_id, to_member_id, amount_cents,
        TO_CHAR(settled_at, 'YYYY-MM-DD') AS settled_at,
        note, created_at
    `) as SettlementRecord[];

    await sql`UPDATE sl_groups SET updated_at = NOW() WHERE id = ${groupId}`;

    return NextResponse.json({ settlement: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("POST /api/groups/[id]/settlements error:", err);
    return NextResponse.json({ error: "Failed to record settlement." }, { status: 500 });
  }
}
