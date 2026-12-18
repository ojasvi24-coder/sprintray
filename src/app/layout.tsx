import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto", display: "swap" });

export const metadata: Metadata = {
  title: "SprintRay Concept",
  description: "Independent concept project built for a challenge brief. Demo data only.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("sp_theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" data-theme={theme} className={roboto.variable}>
      <body className="min-h-screen flex flex-col bg-bg text-fg">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-4 py-3 text-sm text-muted flex flex-wrap gap-x-4 gap-y-1">
          <span>Independent concept project built for a challenge brief. Not affiliated with or endorsed by SprintRay.</span>
          <a className="underline" href="/about">About</a>
          <a className="underline" href="/privacy">Data and privacy</a>
          <a className="underline" href="/credits">Data and Credits</a>
        </footer>
      </body>
    </html>
  );
}
