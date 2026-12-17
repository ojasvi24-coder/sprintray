import { z } from "zod";

export class ValidationError extends Error {}

export const id = z.string().regex(/^[a-z0-9]{20,40}$/, "Invalid id");
export const isId = (v: string) => id.safeParse(v).success;

/** Parse untrusted input, or fail with a message safe to show. */
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new ValidationError(r.error.issues[0]?.message ?? "Invalid input");
  return r.data;
}
