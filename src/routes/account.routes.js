import { Router } from "express";
import { openAccount, listMyAccounts, getAccountById, getAccountEntries, getStatement }
  from "../controllers/account.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { openAccountSchema, entriesQuerySchema, statementQuerySchema }
  from "../validators/account.validator.js";

const router = Router();

router.use(verifyJWT); // every account route needs login

router.post("/", validate(openAccountSchema), openAccount);
router.get("/", listMyAccounts);
router.get("/:id", getAccountById);


router.get("/:id/entries", validate(entriesQuerySchema, "query"), getAccountEntries);
router.get("/:id/statement", validate(statementQuerySchema, "query"), getStatement);
export default router;