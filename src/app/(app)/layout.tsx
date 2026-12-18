import { cookies } from "next/headers";
import { navFor } from "@/domain/nav";
import { demoMode } from "@/lib/demo";
import { requireActor } from "@/server/session";
import { flags } from "@/modules/ai/flags";
import { AppShell } from "@/ui/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  const jar = await cookies();
  const theme = jar.get("sp_theme")?.value === "light" ? "light" : "dark";
  return (
    <AppShell name={actor.name} role={actor.role} homePath={actor.homePath} theme={theme} demo={demoMode()} nav={navFor(actor.role, actor.homePath)} copilotOn={flags.copilot()} collapsedInitial={jar.get("sp_nav")?.value === "collapsed"}>
      {children}
    </AppShell>
  );
}
