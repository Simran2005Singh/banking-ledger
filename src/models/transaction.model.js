import mongoose, { Schema } from "mongoose";
import { TXN_TYPE, TXN_STATUS } from "../constants.js";

const transactionSchema = new Schema(
  {
    type: { type: String, enum: Object.values(TXN_TYPE), required: true },
    fromAccount: { type: Schema.Types.ObjectId, ref: "Account" },
    toAccount: { type: Schema.Types.ObjectId, ref: "Account" },
    amount: {
      type: Number,
      required: true,
      min: [1, "Amount must be at least 1 paisa"],
      validate: { validator: Number.isInteger, message: "Amount must be an integer (paise)" },
    },
    status: { type: String, enum: Object.values(TXN_STATUS), default: TXN_STATUS.PENDING },
    idempotencyKey: { type: String, unique: true, sparse: true },
    reference: { type: String, trim: true },
  },
  { timestamps: true }
);

export const Transaction = mongoose.model("Transaction", transactionSchema);