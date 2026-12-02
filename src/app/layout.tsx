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
  title: "SplitLedger — Group Expense Splitter & Debt Simplification Engine",
  description:
    "Full-stack group expense splitter using integer-cents accounting and a minimum-transfer debt simplification algorithm. Built by Wojciech Kozłowski.",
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
