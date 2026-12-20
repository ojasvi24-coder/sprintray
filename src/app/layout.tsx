import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { cookies } from "next/headers";
import Link from "next/link";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });

export const metadata: Metadata = {
  title: "SprintRay Concept",
  description: "Independent concept project built for a challenge brief. Demo data only.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("sp_theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" data-theme={theme} className={geist.variable}>
      <body className="min-h-screen flex flex-col bg-bg text-fg">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-4 py-3 text-sm text-muted flex flex-wrap gap-x-4 gap-y-1">
          <span>Independent concept project, not affiliated with SprintRay.</span>
          <Link className="underline" href="/about">About</Link>
          <Link className="underline" href="/privacy">Data and privacy</Link>
          <Link className="underline" href="/credits">Data and Credits</Link>
        </footer>
      </body>
    </html>
  );
}
