import { z } from "zod";

export const openAccountSchema = z.object({
  currency: z.enum(["INR"]).default("INR"),
});