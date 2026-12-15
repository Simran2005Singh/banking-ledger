import { Router } from "express";
import asyncHandler from "../utils/asynchandler.js";
import ApiResponse from "../utils/apiresponse.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import { runIntegrityChecks } from "../services/integrity.service.js";
import { ROLES } from "../constants.js";

const router = Router();
router.use(verifyJWT, requireRole(ROLES.ADMIN));

router.get(
  "/integrity-check",
  asyncHandler(async (req, res) => {
    const report = await runIntegrityChecks();
    return res
      .status(200)
      .json(new ApiResponse(200, report, report.ok ? "Ledger is consistent" : "Integrity issues found"));
  })
);

export default router;