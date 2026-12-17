import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto", display: "swap" });

export const metadata: Metadata = {
  title: "SprintRay Practice (concept prototype)",
  description: "Concept prototype built for the SprintRay engineering challenge. Demo data, not for clinical use.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("sp_theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" data-theme={theme} className={roboto.variable}>
      <body className="min-h-screen flex flex-col bg-bg text-fg">
        <div role="note" className="bg-overlay text-muted text-sm px-4 py-2 border-b border-line">
          Demo data, not for clinical use. Synthetic patients only. 3D scans are generated in code. AI and printer output are simulated and labeled.
        </div>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-4 py-3 text-sm text-muted flex flex-wrap gap-x-4 gap-y-1">
          <span>Concept prototype built for the SprintRay engineering challenge. Not an official SprintRay product.</span>
          <a className="underline" href="/privacy">Data and privacy</a>
          <a className="underline" href="/credits">Image credits</a>
        </footer>
      </body>
    </html>
  );
}
