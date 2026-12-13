import crypto from "node:crypto";
import { Account } from "../models/account.model.js";
import ApiError from "./apierror.js";

const generateAccountNumber = async () => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const number = crypto.randomInt(0, 1_000_000_000_000).toString().padStart(12, "0");
    const exists = await Account.exists({ accountNumber: number });
    if (!exists) return number;
  }
  throw new ApiError(500, "Could not generate a unique account number");
};

export default generateAccountNumber;