import type { Role } from "@/lib/permissions";

declare module "next-auth" {
  interface Session { user: { id: string; role: Role; practiceId: string; name?: string | null; email?: string | null } }
}
