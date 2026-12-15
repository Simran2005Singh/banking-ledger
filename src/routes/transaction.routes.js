import { Router } from "express";
import { deposit, withdraw, transfer, getTransaction } from "../controllers/transaction.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import idempotency from "../middlewares/idempotency.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { depositSchema, withdrawSchema, transferSchema } from "../validators/transaction.validator.js";
import { moneyLimiter } from "../middlewares/ratelimiter.middleware.js";
const router = Router();
router.use(verifyJWT, moneyLimiter);

router.post("/deposit", idempotency, validate(depositSchema), deposit);
router.post("/withdraw", idempotency, validate(withdrawSchema), withdraw);
router.post("/transfer", idempotency, validate(transferSchema), transfer);
router.get("/:id", getTransaction);



export default router;