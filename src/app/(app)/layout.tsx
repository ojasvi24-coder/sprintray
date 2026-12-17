import { cookies } from "next/headers";
import { AppNav } from "@/components/AppNav";
import { demoMode } from "@/lib/demo";
import { requireActor } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  const theme = (await cookies()).get("sp_theme")?.value === "light" ? "light" : "dark";
  return (
    <>
      <AppNav name={actor.name} role={actor.role} homePath={actor.homePath} theme={theme} demo={demoMode()} />
      {children}
    </>
  );
}
