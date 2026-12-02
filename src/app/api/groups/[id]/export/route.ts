import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { loadOwnedGroupDetail } from "@/lib/group-loader";
import { escapeCsvField } from "@/lib/utils";

export const dynamic = "force-dynamic";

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

    const memberNames = new Map(detail.members.map((m) => [m.id, m.name]));
    const headers = [
      "Type",
      "Date",
      "Title / Description",
      "Category",
      "Paid By / From",
      "Recipient / Split Mode",
      "Amount",
      "Currency",
      "Per-Member Breakdown",
      "Notes",
    ];

    const lines = [headers.join(",")];

    for (const exp of detail.expenses) {
      const breakdown = (exp.splits ?? [])
        .map(
          (sp) =>
            `${memberNames.get(sp.member_id) ?? "Member"}: ${(sp.share_cents / 100).toFixed(2)}`
        )
        .join(" | ");

      lines.push(
        [
          "Expense",
          exp.expense_date,
          exp.title,
          exp.category,
          memberNames.get(exp.paid_by_member_id) ?? "Unknown",
          exp.split_type,
          (exp.amount_cents / 100).toFixed(2),
          detail.group.currency,
          breakdown,
          exp.notes,
        ]
          .map(escapeCsvField)
          .join(",")
      );
    }

    for (const st of detail.settlements) {
      lines.push(
        [
          "Settlement",
          st.settled_at,
          "Recorded Settlement",
          "Settlement",
          memberNames.get(st.from_member_id) ?? "Unknown",
          memberNames.get(st.to_member_id) ?? "Unknown",
          (st.amount_cents / 100).toFixed(2),
          detail.group.currency,
          "",
          st.note,
        ]
          .map(escapeCsvField)
          .join(",")
      );
    }

    const safeSlug = detail.group.share_slug.replace(/[^a-z0-9-]/gi, "-");
    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="splitledger-${safeSlug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/groups/[id]/export error:", err);
    return NextResponse.json({ error: "Failed to export CSV ledger." }, { status: 500 });
  }
}
