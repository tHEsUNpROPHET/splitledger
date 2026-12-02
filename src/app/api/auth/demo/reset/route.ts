import { NextResponse } from "next/server";
import { DEMO_EMAIL, resetDemoUserData } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (user.email !== DEMO_EMAIL) {
      return NextResponse.json(
        { error: "Demo reset is only available inside the Demo Workspace account." },
        { status: 403 }
      );
    }
    await resetDemoUserData();
    return NextResponse.json({ ok: true, restoredGroups: 2 });
  } catch (err) {
    console.error("POST /api/auth/demo/reset error:", err);
    return NextResponse.json({ error: "Failed to reset demo data." }, { status: 500 });
  }
}
