"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/login/actions";
import { CommandPalette } from "./CommandPalette";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/patients", label: "Patients" },
  { href: "/schedule", label: "Schedule" },
  { href: "/cases", label: "Cases" },
];

export function AppNav({ name, role, homePath, theme }: { name: string; role: string; homePath: string; theme: "dark" | "light" }) {
  const path = usePathname();
  const link = "min-h-11 px-3 inline-flex items-center rounded-sm text-sm transition-colors duration-150 hover:bg-overlay";
  return (
    <header className="border-b border-line bg-surface">
      <nav aria-label="Main" className="mx-auto max-w-7xl px-4 flex items-center gap-1 flex-wrap">
        <Link href={homePath} className="font-bold mr-3 min-h-11 inline-flex items-center">
          <span aria-hidden className="inline-block size-2.5 rounded-full bg-primary mr-2" />SprintRay Practice
        </Link>
        {LINKS.map((l) => {
          const on = path === l.href || path.startsWith(l.href + "/");
          return <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined} className={`${link} ${on ? "bg-overlay font-medium" : "text-muted"}`}>{l.label}</Link>;
        })}
        <div className="ml-auto flex items-center gap-2">
          <CommandPalette />
          <ThemeToggle initial={theme} />
          <span className="text-sm text-muted hidden md:inline">{name} · <span className="capitalize">{role.replace("_", " ")}</span></span>
          <form action={logout}><button className={`${link} bg-overlay`}>Switch role</button></form>
        </div>
      </nav>
    </header>
  );
}
