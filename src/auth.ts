import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { audit } from "@/server/audit";
import { getDb } from "@/server/db";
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
        const u = await db.user.findUnique({ where: { email: input.data.email.toLowerCase() } });
        if (!u || !(await bcrypt.compare(input.data.password, u.passwordHash))) return null;
        await audit(db, { id: u.id, role: u.role, name: u.name }, "login", "session");
        return { id: u.id, name: u.name, email: u.email, role: u.role };
      },
    }),
  ],
});
