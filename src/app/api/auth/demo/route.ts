import { NextResponse } from "next/server";
import { ensureDemoUserWithSeedData } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await ensureDemoUserWithSeedData();
    await setSessionCookie({ id: user.id, email: user.email, name: user.name });
    return NextResponse.json({ user });
  } catch (err) {
    console.error("POST /api/auth/demo error:", err);
    return NextResponse.json(
      { error: "Unable to launch demo workspace." },
      { status: 500 }
    );
  }
}
