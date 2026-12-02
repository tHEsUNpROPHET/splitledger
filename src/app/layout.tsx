import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://spledger.vercel.app"),
  title: "SplitLedger — Group Expense Splitter & Debt Simplification Engine",
  description:
    "Full-stack group expense splitter using integer-cents accounting and a minimum-transfer debt simplification algorithm. Built by Wojciech Kozłowski.",
  openGraph: {
    title: "SplitLedger — Group Expense Splitter & Debt Simplification Engine",
    description:
      "Integer-cents group expense splitting across Equal, Exact, and Percentage modes with greedy min-cash-flow debt simplification and shareable summaries.",
    url: "https://spledger.vercel.app",
    siteName: "SplitLedger",
    images: [
      {
        url: "/og-dashboard.png",
        width: 1024,
        height: 640,
        alt: "SplitLedger Group Expense Splitter Dashboard",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SplitLedger — Group Expense Splitter & Debt Simplification Engine",
    description:
      "Integer-cents group expense splitting with greedy min-cash-flow debt simplification and shareable summaries.",
    images: ["/og-dashboard.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#0D0F12] text-[#F3F5F8] font-sans selection:bg-[#F59E0B]/25 selection:text-white flex flex-col">
        {children}
      </body>
    </html>
  );
}
