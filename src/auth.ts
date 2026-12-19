import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { audit } from "@/server/audit";
import { getDb } from "@/server/db";
import { runUnscoped, runWithPractice } from "@/server/tenancy";
import { authConfig } from "./auth.config";

const credentials = z.object({ email: z.email().max(200), password: z.string().min(1).max(200) });

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const input = credentials.safeParse(raw);
        if (!input.success) return null;
        const db = getDb();
        // Sign-in is the one place that looks users up before any practice is known.
        const u = await runUnscoped(() => db.user.findUnique({ where: { email: input.data.email.toLowerCase() } }));
        if (!u || u.active === false || !(await bcrypt.compare(input.data.password, u.passwordHash))) return null;
        await runWithPractice(u.practiceId, () => audit(db, { id: u.id, role: u.role, name: u.name }, "login", "session"));
        return { id: u.id, name: u.name, email: u.email, role: u.role, practiceId: u.practiceId };
      },
    }),
  ],
});
