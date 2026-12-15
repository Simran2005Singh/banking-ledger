import { z } from "zod";

export const openAccountSchema = z.object({
  currency: z.enum(["INR"]).default("INR"),
});
export const entriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(["debit", "credit"]).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const statementQuerySchema = z
  .object({
    from: z.coerce.date().default(() => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
    to: z.coerce.date().default(() => new Date()),
  })
  .refine((d) => d.from < d.to, { message: "'from' must be before 'to'" });