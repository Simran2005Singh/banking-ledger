import mongoose, { Schema } from "mongoose";
import { ENTRY_TYPE } from "../constants.js";

const ledgerEntrySchema = new Schema(
  {
    account: { type: Schema.Types.ObjectId, ref: "Account", required: true },
    transaction: { type: Schema.Types.ObjectId, ref: "Transaction", required: true },
    entryType: { type: String, enum: Object.values(ENTRY_TYPE), required: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: "Amount must be an integer (paise)" },
    },
    balanceAfter: { type: Number, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ledgerEntrySchema.index({ account: 1, createdAt: -1 });
ledgerEntrySchema.index({ transaction: 1 });

ledgerEntrySchema.pre("save", async function () {
  if (!this.isNew) throw new Error("Ledger entries are immutable");
});

const blockMutation = async function () {
  throw new Error("Ledger entries cannot be updated or deleted");
};
[
  "updateOne", "updateMany", "findOneAndUpdate", "replaceOne",
  "findOneAndReplace", "findOneAndDelete", "deleteOne", "deleteMany",
].forEach((op) => ledgerEntrySchema.pre(op, blockMutation));

export const LedgerEntry = mongoose.model("LedgerEntry", ledgerEntrySchema);