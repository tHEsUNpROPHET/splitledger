# SplitLedger — Group Expense Splitter & Debt Simplification Engine

Full-stack group expense tracker and settlement engine built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, and **Neon Serverless PostgreSQL**, deployed on **Vercel**.

Built by **Wojciech Kozłowski** using AI-assisted development (Google Antigravity).

## Core Engineering Highlights

- **Exact Integer-Cents Accounting:** All monetary amounts and split allocations are stored as integers (`amount_cents`, `share_cents`), eliminating floating-point drift. Equal splits distribute remainder cents deterministically; percentage splits use the **Largest Remainder (Hamilton)** method so shares always sum to the exact expense total.
- **Greedy Min-Cash-Flow Debt Simplification:** Collapses tangled pairwise IOUs across group members into at most n-1 settlement transfers for n members (greedy: near-minimal, not guaranteed optimal), tracking raw pairwise IOU edge counts vs. simplified transfer count.
- **6-Table Relational PostgreSQL Schema:** Isolated `sl_users`, `sl_groups`, `sl_members`, `sl_expenses`, `sl_expense_splits`, and `sl_settlements` tables with foreign-key cascading, referential integrity checks on member deletion (`409` guard), and zero-sum net balance verification.
- **Multi-Group Workspace & Public Share Links:** Manage multiple groups with independent currencies (`EUR`, `PLN`, `USD`, `GBP`), log expenses across `Equal`, `Exact`, and `Percentage` split modes, record/undo settlements, export RFC-4180 CSV ledgers, and share read-only group summaries via `/s/[slug]`.
- **Auth & Security:** Signed `HttpOnly` JWT sessions (`sl_session`), `bcryptjs` password hashing, Zod request validation, sliding-window rate limiting, and a one-click resettable Demo Workspace (`Lisbon Architecture Trip` & `Warsaw Loft — Shared Flat`).
