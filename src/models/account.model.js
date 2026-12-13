import mongoose, { Schema } from "mongoose";
import { ACCOUNT_STATUS } from "../constants.js";

const accountSchema = new Schema(
  {
    owner: { 
      type: Schema.Types.ObjectId,
      ref: "User", 
      required: true, 
      index: true 
    },
    accountNumber: { 
    type: String, 
    required: true, 
    unique: true
   },
    currency: { type: String, default: "INR", uppercase: true },
    balance: {
      type: Number,
      default: 0,
      min: [0, "Balance cannot be negative"],
      validate: { validator: Number.isInteger, message: "Balance must be an integer (paise)" },
    },
    status: { type: String, enum: Object.values(ACCOUNT_STATUS), default: ACCOUNT_STATUS.ACTIVE },
  },
  { timestamps: true, versionKey: "version", optimisticConcurrency: true }
);

export const Account = mongoose.model("Account", accountSchema);