import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import { MEMBER_AVATAR_COLORS, type MemberRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const addMemberSchema = z.object({
  name: z.string().trim().min(1, "Member name is required.").max(60),
  email: z.string().trim().email("Invalid email.").optional().or(z.literal("")).nullable(),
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
    const parsed = addMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member input." },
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

    const existingCount = (await sql`
      SELECT COUNT(*)::int AS count FROM sl_members WHERE group_id = ${groupId}
    `) as { count: number }[];
    const count = existingCount[0]?.count ?? 0;

    if (count >= 25) {
      return NextResponse.json(
        { error: "Maximum 25 members per group reached." },
        { status: 400 }
      );
    }

    const memberId = generateId("mem");
    const color = MEMBER_AVATAR_COLORS[count % MEMBER_AVATAR_COLORS.length];

    const inserted = (await sql`
      INSERT INTO sl_members (id, group_id, name, email, avatar_color)
      VALUES (${memberId}, ${groupId}, ${parsed.data.name}, ${parsed.data.email || null}, ${color})
      RETURNING id, group_id, name, email, avatar_color, created_at
    `) as MemberRecord[];

    await sql`UPDATE sl_groups SET updated_at = NOW() WHERE id = ${groupId}`;

    return NextResponse.json({ member: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("POST /api/groups/[id]/members error:", err);
    return NextResponse.json({ error: "Failed to add member." }, { status: 500 });
  }
}
