import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import { generateId } from "./utils";
import { splitEqualCents, splitPercentageCents } from "./debt-engine";
import { MEMBER_AVATAR_COLORS, type SplitType } from "./types";

let cachedSql: NeonQueryFunction<false, false> | null = null;
let schemaPromise: Promise<void> | null = null;

export function getDb(): NeonQueryFunction<false, false> {
  if (cachedSql) return cachedSql;
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error(
      "Missing DATABASE_URL (or POSTGRES_URL) environment variable. Connect Neon Postgres in Vercel Storage or add it to .env.local."
    );
  }
  cachedSql = neon(connectionString);
  return cachedSql;
}

export async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = getDb();

      await sql`
        CREATE TABLE IF NOT EXISTS sl_users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS sl_groups (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL REFERENCES sl_users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          description TEXT,
          currency TEXT NOT NULL DEFAULT 'EUR',
          share_slug TEXT UNIQUE NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS sl_members (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL REFERENCES sl_groups(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          email TEXT,
          avatar_color TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS sl_expenses (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL REFERENCES sl_groups(id) ON DELETE CASCADE,
          paid_by_member_id TEXT NOT NULL REFERENCES sl_members(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Other',
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          split_type TEXT NOT NULL DEFAULT 'equal',
          expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS sl_expense_splits (
          id TEXT PRIMARY KEY,
          expense_id TEXT NOT NULL REFERENCES sl_expenses(id) ON DELETE CASCADE,
          member_id TEXT NOT NULL REFERENCES sl_members(id) ON DELETE CASCADE,
          share_cents INTEGER NOT NULL CHECK (share_cents >= 0),
          percentage NUMERIC(5,2)
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS sl_settlements (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL REFERENCES sl_groups(id) ON DELETE CASCADE,
          from_member_id TEXT NOT NULL REFERENCES sl_members(id) ON DELETE CASCADE,
          to_member_id TEXT NOT NULL REFERENCES sl_members(id) ON DELETE CASCADE,
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          settled_at DATE NOT NULL DEFAULT CURRENT_DATE,
          note TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`CREATE INDEX IF NOT EXISTS idx_sl_groups_owner ON sl_groups(owner_id, updated_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_sl_members_group ON sl_members(group_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_sl_expenses_group_date ON sl_expenses(group_id, expense_date DESC, created_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_sl_splits_expense ON sl_expense_splits(expense_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_sl_settlements_group ON sl_settlements(group_id, settled_at DESC)`;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }

  return schemaPromise;
}

export interface DbUser {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export const DEMO_EMAIL = "demo@splitledger.dev";

async function findOrCreateDemoUser(): Promise<DbUser> {
  await ensureSchema();
  const sql = getDb();

  const existing = (await sql`
    SELECT id, email, name, created_at FROM sl_users WHERE email = ${DEMO_EMAIL} LIMIT 1
  `) as DbUser[];

  if (existing.length > 0) return existing[0];

  const id = generateId("usr");
  const passwordHash = await bcrypt.hash("demo-splitledger-2026", 10);
  const inserted = (await sql`
    INSERT INTO sl_users (id, email, name, password_hash)
    VALUES (${id}, ${DEMO_EMAIL}, ${"Demo Workspace"}, ${passwordHash})
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
    RETURNING id, email, name, created_at
  `) as DbUser[];
  return inserted[0];
}

export async function ensureDemoUserWithSeedData(): Promise<DbUser> {
  const user = await findOrCreateDemoUser();
  const sql = getDb();

  const countRows = (await sql`
    SELECT COUNT(*)::int AS total FROM sl_groups WHERE owner_id = ${user.id}
  `) as { total: number }[];

  if ((countRows[0]?.total ?? 0) === 0) {
    await seedDemoGroups(user.id);
  }

  return user;
}

export async function resetDemoUserData(): Promise<DbUser> {
  const user = await findOrCreateDemoUser();
  const sql = getDb();
  await sql`DELETE FROM sl_groups WHERE owner_id = ${user.id}`;
  await seedDemoGroups(user.id);
  return user;
}

function isoDateOffset(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

interface SeedExpense {
  title: string;
  category: string;
  amountCents: number;
  paidBy: string;
  splitType: SplitType;
  dateOffset: number;
  notes?: string;
  participants?: string[];
  exactCents?: Record<string, number>;
  percentages?: Record<string, number>;
}

async function seedDemoGroups(userId: string): Promise<void> {
  const sql = getDb();

  // Group 1: Lisbon Architecture Trip (5 friends, EUR, 10 expenses across all 3 split types)
  const lisbonId = generateId("grp");
  await sql`
    INSERT INTO sl_groups (id, owner_id, name, description, currency, share_slug)
    VALUES (
      ${lisbonId},
      ${userId},
      ${"Lisbon Architecture Trip"},
      ${"5-day studio study trip — Chiado loft, museum passes, dinners & Sintra transit."},
      ${"EUR"},
      ${"lisbon-architecture-demo"}
    )
    ON CONFLICT (share_slug) DO UPDATE SET share_slug = ${`lisbon-demo-${Date.now().toString(36)}`}
  `;

  const lisbonNames = [
    { name: "Wojciech", email: "wojciech@studio.example" },
    { name: "Maya", email: "maya@studio.example" },
    { name: "Lucas", email: "lucas@studio.example" },
    { name: "Elena", email: "elena@studio.example" },
    { name: "Tomas", email: "tomas@studio.example" },
  ];

  const lisbonMemberIds: Record<string, string> = {};
  for (let i = 0; i < lisbonNames.length; i++) {
    const mId = generateId("mem");
    lisbonMemberIds[lisbonNames[i].name] = mId;
    await sql`
      INSERT INTO sl_members (id, group_id, name, email, avatar_color)
      VALUES (
        ${mId},
        ${lisbonId},
        ${lisbonNames[i].name},
        ${lisbonNames[i].email},
        ${MEMBER_AVATAR_COLORS[i % MEMBER_AVATAR_COLORS.length]}
      )
    `;
  }

  const allLisbon = lisbonNames.map((n) => n.name);
  const lisbonExpenses: SeedExpense[] = [
    {
      title: "Chiado Courtyard Loft (4 Nights)",
      category: "Lodging",
      amountCents: 112000,
      paidBy: "Wojciech",
      splitType: "equal",
      dateOffset: -12,
      notes: "Booked directly with host; 3 bedrooms + terrace.",
      participants: allLisbon,
    },
    {
      title: "MAAT & Calouste Gulbenkian Tickets",
      category: "Activities",
      amountCents: 11500,
      paidBy: "Maya",
      splitType: "equal",
      dateOffset: -10,
      participants: allLisbon,
    },
    {
      title: "Seafood Dinner at Cervejaria Ramiro",
      category: "Dining",
      amountCents: 26450,
      paidBy: "Lucas",
      splitType: "exact",
      dateOffset: -10,
      notes: "Exact dish split — Elena & Tomas skipped wine pairing.",
      exactCents: {
        Wojciech: 6250,
        Maya: 5900,
        Lucas: 6100,
        Elena: 4100,
        Tomas: 4100,
      },
    },
    {
      title: "Sintra Train + Tuk-Tuk Charter",
      category: "Transit",
      amountCents: 13800,
      paidBy: "Elena",
      splitType: "equal",
      dateOffset: -9,
      participants: allLisbon,
    },
    {
      title: "Time Out Market Lunch & Pastéis",
      category: "Dining",
      amountCents: 9400,
      paidBy: "Tomas",
      splitType: "equal",
      dateOffset: -9,
      participants: ["Wojciech", "Maya", "Lucas", "Tomas"],
    },
    {
      title: "Grocery Run & Morning Espresso",
      category: "Groceries",
      amountCents: 7860,
      paidBy: "Maya",
      splitType: "equal",
      dateOffset: -8,
      participants: allLisbon,
    },
    {
      title: "LX Factory Rooftop Drinks",
      category: "Dining",
      amountCents: 12000,
      paidBy: "Wojciech",
      splitType: "percentage",
      dateOffset: -8,
      notes: "Weighted split based on rounds ordered.",
      percentages: {
        Wojciech: 25,
        Maya: 25,
        Lucas: 25,
        Elena: 15,
        Tomas: 10,
      },
    },
    {
      title: "Airport Van Transfer (Return)",
      category: "Transit",
      amountCents: 7200,
      paidBy: "Lucas",
      splitType: "equal",
      dateOffset: -7,
      participants: allLisbon,
    },
    {
      title: "Tapas & Vinho Verde Farewell",
      category: "Dining",
      amountCents: 19600,
      paidBy: "Elena",
      splitType: "equal",
      dateOffset: -7,
      participants: allLisbon,
    },
    {
      title: "Architectural Bookshop Prints (Shared)",
      category: "Supplies",
      amountCents: 6400,
      paidBy: "Maya",
      splitType: "equal",
      dateOffset: -6,
      notes: "Reference monographs for studio library.",
      participants: ["Wojciech", "Maya", "Elena"],
    },
  ];

  await insertSeedExpenses(lisbonId, lisbonMemberIds, lisbonExpenses);

  // Record 1 partial settlement in Lisbon group
  await sql`
    INSERT INTO sl_settlements (id, group_id, from_member_id, to_member_id, amount_cents, settled_at, note)
    VALUES (
      ${generateId("stl")},
      ${lisbonId},
      ${lisbonMemberIds["Tomas"]},
      ${lisbonMemberIds["Wojciech"]},
      ${15000},
      ${isoDateOffset(-4)},
      ${"SEPA transfer for lodging share"}
    )
  `;

  // Group 2: Warsaw Loft — Shared Flat (3 roommates, PLN, 5 expenses)
  const loftId = generateId("grp");
  await sql`
    INSERT INTO sl_groups (id, owner_id, name, description, currency, share_slug)
    VALUES (
      ${loftId},
      ${userId},
      ${"Warsaw Loft — Shared Flat"},
      ${"Monthly utilities, fiber internet, household supplies & weekend groceries."},
      ${"PLN"},
      ${"warsaw-loft-demo"}
    )
    ON CONFLICT (share_slug) DO UPDATE SET share_slug = ${`warsaw-demo-${Date.now().toString(36)}`}
  `;

  const loftNames = [
    { name: "Wojciech", email: "wojciech@loft.example" },
    { name: "Kuba", email: "kuba@loft.example" },
    { name: "Ania", email: "ania@loft.example" },
  ];

  const loftMemberIds: Record<string, string> = {};
  for (let i = 0; i < loftNames.length; i++) {
    const mId = generateId("mem");
    loftMemberIds[loftNames[i].name] = mId;
    await sql`
      INSERT INTO sl_members (id, group_id, name, email, avatar_color)
      VALUES (
        ${mId},
        ${loftId},
        ${loftNames[i].name},
        ${loftNames[i].email},
        ${MEMBER_AVATAR_COLORS[(i + 1) % MEMBER_AVATAR_COLORS.length]}
      )
    `;
  }

  const allLoft = loftNames.map((n) => n.name);
  const loftExpenses: SeedExpense[] = [
    {
      title: "Electricity & Heating Bill (Nov)",
      category: "Utilities",
      amountCents: 64200,
      paidBy: "Wojciech",
      splitType: "equal",
      dateOffset: -9,
      participants: allLoft,
    },
    {
      title: "1 Gbps Fiber Internet",
      category: "Utilities",
      amountCents: 11900,
      paidBy: "Kuba",
      splitType: "equal",
      dateOffset: -8,
      participants: allLoft,
    },
    {
      title: "Hala Mirowska Groceries",
      category: "Groceries",
      amountCents: 31850,
      paidBy: "Ania",
      splitType: "equal",
      dateOffset: -5,
      participants: allLoft,
    },
    {
      title: "Specialty Coffee Beans & Filters",
      category: "Groceries",
      amountCents: 14800,
      paidBy: "Wojciech",
      splitType: "equal",
      dateOffset: -3,
      participants: ["Wojciech", "Kuba"],
    },
    {
      title: "Cleaning & Kitchen Supplies",
      category: "Supplies",
      amountCents: 18600,
      paidBy: "Kuba",
      splitType: "equal",
      dateOffset: -2,
      participants: allLoft,
    },
  ];

  await insertSeedExpenses(loftId, loftMemberIds, loftExpenses);
  // Ensure Lisbon Architecture Trip is the most recently updated default demo group
  await sql`UPDATE sl_groups SET updated_at = NOW() + INTERVAL '5 seconds' WHERE id = ${lisbonId}`;
}

async function insertSeedExpenses(
  groupId: string,
  memberMap: Record<string, string>,
  expenses: SeedExpense[]
): Promise<void> {
  const sql = getDb();

  for (const exp of expenses) {
    const expId = generateId("exp");
    const payerId = memberMap[exp.paidBy];

    await sql`
      INSERT INTO sl_expenses (
        id, group_id, paid_by_member_id, title, category, amount_cents, split_type, expense_date, notes
      )
      VALUES (
        ${expId},
        ${groupId},
        ${payerId},
        ${exp.title},
        ${exp.category},
        ${exp.amountCents},
        ${exp.splitType},
        ${isoDateOffset(exp.dateOffset)},
        ${exp.notes ?? null}
      )
    `;

    let splitRows: { memberId: string; shareCents: number; percentage: number | null }[] = [];

    if (exp.splitType === "exact" && exp.exactCents) {
      splitRows = Object.entries(exp.exactCents).map(([name, cents]) => ({
        memberId: memberMap[name],
        shareCents: cents,
        percentage: null,
      }));
    } else if (exp.splitType === "percentage" && exp.percentages) {
      const entries = Object.entries(exp.percentages).map(([name, pct]) => ({
        memberId: memberMap[name],
        percentage: pct,
      }));
      splitRows = splitPercentageCents(exp.amountCents, entries);
    } else {
      const ids = (exp.participants ?? Object.keys(memberMap)).map((n) => memberMap[n]);
      splitRows = splitEqualCents(exp.amountCents, ids);
    }

    for (const sp of splitRows) {
      await sql`
        INSERT INTO sl_expense_splits (id, expense_id, member_id, share_cents, percentage)
        VALUES (${generateId("spl")}, ${expId}, ${sp.memberId}, ${sp.shareCents}, ${sp.percentage})
      `;
    }
  }
}
