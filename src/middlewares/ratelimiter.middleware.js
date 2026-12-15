import rateLimit from "express-rate-limit";

const skip = () => process.env.DISABLE_RATE_LIMIT === "true";

const make = (limit, windowMs, message, extra = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip,
    message: { success: false, statusCode: 429, message },
    ...extra,
  });

export const generalLimiter = make(300, 60_000, "Too many requests, slow down");
export const authLimiter = make(10, 15 * 60_000, "Too many attempts, try again in 15 minutes");
export const moneyLimiter = make(30, 60_000, "Too many transactions, slow down", {
  keyGenerator: (req) => String(req.user?._id ?? "anon"),
});