"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { logout } from "@/app/login/actions";
import type { Role } from "@/auth/permissions";
import { navFor } from "@/domain/nav";
import { CommandPalette } from "./CommandPalette";
import { Shortcuts } from "./Shortcuts";
import { ThemeToggle } from "./ThemeToggle";

export function AppNav({ name, role, homePath, theme }: { name: string; role: Role; homePath: string; theme: "dark" | "light" }) {
  const path = usePathname();
  const [keys, setKeys] = useState(false);
  const nav = useMemo(() => navFor(role, homePath), [role, homePath]);
  const openKeys = useMemo(() => () => setKeys(true), []);
  const link = "min-h-11 px-3 inline-flex items-center rounded-sm text-sm transition-colors duration-150 hover:bg-overlay";
  return (
    <header className="border-b border-line bg-surface">
      <nav aria-label="Main" className="mx-auto max-w-7xl px-4 flex items-center gap-1 flex-wrap">
        <Link href={homePath} className="font-bold mr-3 min-h-11 inline-flex items-center">
          <span aria-hidden className="inline-block size-2.5 rounded-full bg-primary mr-2" />SprintRay Practice
        </Link>
        {nav.map((l) => {
          const on = path === l.href || path.startsWith(l.href + "/");
          return <Link key={l.id} href={l.href} aria-current={on ? "page" : undefined} className={`${link} ${on ? "bg-overlay font-medium" : "text-muted"}`}>{l.label}</Link>;
        })}
        <div className="ml-auto flex items-center gap-2">
          <CommandPalette nav={nav} onShortcuts={openKeys} />
          <ThemeToggle initial={theme} />
          <span className="text-sm text-muted hidden lg:inline">{name}, <span className="capitalize">{role.replace("_", " ")}</span></span>
          <form action={logout}><button className={`${link} bg-overlay`}>Switch role</button></form>
        </div>
      </nav>
      <Shortcuts nav={nav} open={keys} setOpen={setKeys} />
    </header>
  );
}
