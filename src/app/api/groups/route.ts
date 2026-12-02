import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { generateId, generateShareSlug, getClientIp } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { CURRENCIES, MEMBER_AVATAR_COLORS, type GroupRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters.").max(100),
  description: z.string().trim().max(400).optional().nullable(),
  currency: z.enum(CURRENCIES).optional(),
  members: z
    .array(z.string().trim().min(1).max(60))
    .min(2, "Add at least 2 members to split expenses.")
    .max(20),
});

export async function GET() {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureSchema();
    const sql = getDb();

    const rows = (await sql`
      SELECT
        g.id, g.owner_id, g.name, g.description, g.currency, g.share_slug, g.created_at, g.updated_at,
        (SELECT COUNT(*)::int FROM sl_members m WHERE m.group_id = g.id) AS member_count,
        (SELECT COUNT(*)::int FROM sl_expenses e WHERE e.group_id = g.id) AS expense_count,
        (SELECT COALESCE(SUM(e.amount_cents), 0)::int FROM sl_expenses e WHERE e.group_id = g.id) AS total_spend_cents
      FROM sl_groups g
      WHERE g.owner_id = ${user.id}
      ORDER BY g.updated_at DESC, g.created_at DESC
    `) as GroupRecord[];

    return NextResponse.json({ groups: rows });
  } catch (err) {
    console.error("GET /api/groups error:", err);
    return NextResponse.json({ error: "Failed to load groups." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`sl-create-group:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rl.resetSeconds) } }
      );
    }

    const body = await request.json();
    const parsed = createGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid group input." },
        { status: 400 }
      );
    }

    const uniqueMembers = Array.from(new Set(parsed.data.members.map((m) => m.trim()))).filter(Boolean);
    if (uniqueMembers.length < 2) {
      return NextResponse.json(
        { error: "Provide at least 2 distinct member names." },
        { status: 400 }
      );
    }

    await ensureSchema();
    const sql = getDb();

    const groupId = generateId("grp");
    const shareSlug = generateShareSlug(parsed.data.name);

    const inserted = (await sql`
      INSERT INTO sl_groups (id, owner_id, name, description, currency, share_slug)
      VALUES (
        ${groupId},
        ${user.id},
        ${parsed.data.name},
        ${parsed.data.description || null},
        ${parsed.data.currency ?? "EUR"},
        ${shareSlug}
      )
      RETURNING id, owner_id, name, description, currency, share_slug, created_at, updated_at
    `) as GroupRecord[];

    for (let i = 0; i < uniqueMembers.length; i++) {
      await sql`
        INSERT INTO sl_members (id, group_id, name, email, avatar_color)
        VALUES (
          ${generateId("mem")},
          ${groupId},
          ${uniqueMembers[i]},
          ${null},
          ${MEMBER_AVATAR_COLORS[i % MEMBER_AVATAR_COLORS.length]}
        )
      `;
    }

    return NextResponse.json({ group: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("POST /api/groups error:", err);
    return NextResponse.json({ error: "Failed to create group." }, { status: 500 });
  }
}
