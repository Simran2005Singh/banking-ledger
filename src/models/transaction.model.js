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
    status: { type: String, enum: Object.values(TXN_STATUS), default: TXN_STATUS.COMPLETED },
    initiatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    idempotencyKey: { type: String, required: true },
    requestHash: { type: String, required: true },
    reference: { type: String, trim: true, maxlength: 100 },
  },
  { timestamps: true }
);

// a key is unique per user, so two users can't collide on the same key
transactionSchema.index({ initiatedBy: 1, idempotencyKey: 1 }, { unique: true });

export const Transaction = mongoose.model("Transaction", transactionSchema);