// Auth.js settings shared by the proxy and the server. No database access here.
import type { NextAuthConfig } from "next-auth";
import type { Role } from "@/lib/permissions";

export const IDLE_SECONDS = Math.max(1, Number(process.env.IDLE_MINUTES) || 30) * 60;
const MAX_SESSION_MS = 12 * 3600_000;

export const authConfig = {
  providers: [],
  pages: { signIn: "/login" },
  // The cookie is reissued on activity, so maxAge is an idle timeout.
  session: { strategy: "jwt", maxAge: IDLE_SECONDS },
  callbacks: {
    jwt({ token, user }) {
      if (user) { token.role = (user as { role: Role }).role; token.practiceId = (user as { practiceId: string }).practiceId; token.loginAt = Date.now(); }
      // Absolute end of session, however active.
      return Date.now() - Number(token.loginAt ?? 0) > MAX_SESSION_MS ? null : token;
    },
    session({ session, token }) {
      return { ...session, user: { ...session.user, id: token.sub!, role: token.role as Role, practiceId: token.practiceId as string } };
    },
  },
} satisfies NextAuthConfig;
