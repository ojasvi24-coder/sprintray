import type { Numbering } from "@/domain/teeth";

export const NUMBERING_COOKIE = "sp_numbering";

/** The user's tooth numbering choice, read from a cookie so every screen on the server shows the same system. Universal is the default. */
export async function getNumbering(): Promise<Numbering> {
  try {
    const { cookies } = await import("next/headers");
    return (await cookies()).get(NUMBERING_COOKIE)?.value === "fdi" ? "fdi" : "universal";
  } catch { return "universal"; } // outside a request (tests, scripts)
}

/** Client side: remember the choice for a year. Callers refresh the route so server-rendered numbers change too. */
export function writeNumbering(mode: Numbering) {
  document.cookie = `${NUMBERING_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
}
