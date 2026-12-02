import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { generateId, getClientIp } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`sl-register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.resetSeconds) } }
      );
    }

    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    await ensureSchema();
    const sql = getDb();

    const existing = (await sql`
      SELECT id FROM sl_users WHERE email = ${email} LIMIT 1
    `) as { id: string }[];

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const id = generateId("usr");
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);

    const inserted = (await sql`
      INSERT INTO sl_users (id, email, name, password_hash)
      VALUES (${id}, ${email}, ${parsed.data.name}, ${passwordHash})
      RETURNING id, email, name
    `) as { id: string; email: string; name: string }[];

    await setSessionCookie(inserted[0]);
    return NextResponse.json({ user: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
