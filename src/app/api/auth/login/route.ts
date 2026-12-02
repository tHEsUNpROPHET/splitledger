import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { ensureSchema, getDb } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { getClientIp } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`sl-login:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please wait a minute." },
        { status: 429, headers: { "Retry-After": String(rl.resetSeconds) } }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    await ensureSchema();
    const sql = getDb();

    const rows = (await sql`
      SELECT id, email, name, password_hash
      FROM sl_users
      WHERE email = ${email}
      LIMIT 1
    `) as { id: string; email: string; name: string; password_hash: string }[];

    if (rows.length === 0) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const valid = await bcrypt.compare(parsed.data.password, rows[0].password_hash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const user = { id: rows[0].id, email: rows[0].email, name: rows[0].name };
    await setSessionCookie(user);
    return NextResponse.json({ user });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json({ error: "Sign in failed." }, { status: 500 });
  }
}
