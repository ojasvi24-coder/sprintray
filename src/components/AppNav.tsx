"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { logout, signInAs } from "@/app/login/actions";
import { roleLabel, type Role } from "@/lib/permissions";
import { DEMO_USERS } from "@/lib/demo";
import { navFor } from "@/domain/nav";
import { CommandPalette } from "./CommandPalette";
import { Shortcuts } from "./Shortcuts";
import { ThemeToggle } from "./ThemeToggle";

export function AppNav({ name, role, homePath, theme, demo }: { name: string; role: Role; homePath: string; theme: "dark" | "light"; demo: boolean }) {
  const path = usePathname();
  const [keys, setKeys] = useState(false);
  const nav = useMemo(() => navFor(role, homePath), [role, homePath]);
  const openKeys = useMemo(() => () => setKeys(true), []);
  const link = "min-h-11 px-3 inline-flex items-center rounded-sm text-sm transition-colors duration-150 hover:bg-overlay";
  const item = "w-full min-h-11 px-3 text-left text-sm rounded-sm hover:bg-overlay";
  return (
    <header className="border-b border-line bg-surface">
      <nav aria-label="Main" className="mx-auto max-w-7xl px-4 flex items-center gap-1 flex-wrap">
        <Link href={homePath} className="font-bold mr-1 min-h-11 inline-flex items-center">
          <span aria-hidden className="inline-block size-2.5 rounded-full bg-primary mr-2" />SprintRay Practice
        </Link>
        <span className="mr-3 rounded-sm border border-line px-1.5 py-0.5 text-xs text-muted">Concept prototype</span>
        {nav.map((l) => {
          const on = path === l.href || path.startsWith(l.href + "/");
          return <Link key={l.id} href={l.href} aria-current={on ? "page" : undefined} className={`${link} ${on ? "bg-overlay font-medium" : "text-muted"}`}>{l.label}</Link>;
        })}
        <div className="ml-auto flex items-center gap-2">
          <CommandPalette nav={nav} onShortcuts={openKeys} />
          <ThemeToggle initial={theme} />
          <span className="text-sm text-muted hidden lg:inline">{name}, {roleLabel(role)}</span>
          <details className="relative">
            <summary className={`${link} bg-overlay cursor-pointer list-none`}>{demo ? "Sign in as" : "Account"}</summary>
            <div className="absolute right-0 z-30 mt-1 w-56 rounded-md border border-line bg-raised p-1 shadow-lg">
              {demo && DEMO_USERS.map((u) => (
                <form key={u.key} action={signInAs}>
                  <input type="hidden" name="user" value={u.key} />
                  <button className={item}>{roleLabel(u.role)}<span className="block text-muted text-xs">{u.name}</span></button>
                </form>
              ))}
              <form action={logout}><button className={`${item} ${demo ? "border-t border-line" : ""}`}>Sign out</button></form>
            </div>
          </details>
        </div>
      </nav>
      <Shortcuts nav={nav} open={keys} setOpen={setKeys} />
    </header>
  );
}
