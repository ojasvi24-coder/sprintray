import { redirect } from "next/navigation";
import { getActor } from "@/auth/session";
import { AppNav } from "@/components/AppNav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  return (
    <>
      <AppNav name={actor.name} role={actor.role} homePath={actor.homePath} />
      {children}
    </>
  );
}
