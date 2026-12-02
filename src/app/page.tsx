import { Navbar } from "@/components/Navbar";
import { HomeHeroActions, HomeLedgerSpecimen } from "@/components/HomeShowcase";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSession();

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0F12] text-[#F3F5F8]">
      <Navbar initialUser={user} />

      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#F3F5F8] sm:text-5xl leading-[1.08]">
              Split group expenses with{" "}
              <span className="bg-gradient-to-r from-[#F59E0B] to-[#10B981] bg-clip-text text-transparent">
                minimum transfers.
              </span>
            </h1>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#949BA8]">
              Track shared trips, apartments, and team costs with exact integer-cents accounting
              across equal, exact, and percentage splits. SplitLedger collapses tangled group IOUs
              into the fewest possible payments and generates shareable settlement summaries.
            </p>
          </div>

          <HomeHeroActions initialUser={user} />
          <HomeLedgerSpecimen />
        </section>
      </main>

      <footer className="border-t border-[#1D222B] bg-[#0A0C0F]">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-xs text-[#6B7280] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <span className="font-medium text-[#F3F5F8]">SplitLedger</span>
            <span className="mx-2 text-[#313844]">·</span>
            <span>Built by Wojciech Kozłowski</span>
          </div>
          <div className="font-mono text-[11px]">
            Next.js · TypeScript · Tailwind CSS · PostgreSQL
          </div>
        </div>
      </footer>
    </div>
  );
}
