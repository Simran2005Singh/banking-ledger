import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid account id");
const amount = z
  .number({ invalid_type_error: "Amount must be a number" })
  .int("Amount must be a whole number of paise")
  .positive("Amount must be greater than 0")
  .max(100_000_000, "Amount exceeds the per-transaction limit");
const reference = z.string().trim().max(100).optional();

export const depositSchema = z.object({ accountId: objectId, amount, reference });
export const withdrawSchema = z.object({ accountId: objectId, amount, reference });
export const transferSchema = z.object({
  fromAccountId: objectId,
  toAccountId: objectId,
  amount,
  reference,
});