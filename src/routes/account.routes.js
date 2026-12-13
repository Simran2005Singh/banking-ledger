import { Router } from "express";
import { openAccount, listMyAccounts, getAccountById } from "../controllers/account.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { openAccountSchema } from "../validators/account.validator.js";

const router = Router();

router.use(verifyJWT); // every account route needs login

router.post("/", validate(openAccountSchema), openAccount);
router.get("/", listMyAccounts);
router.get("/:id", getAccountById);

export default router;