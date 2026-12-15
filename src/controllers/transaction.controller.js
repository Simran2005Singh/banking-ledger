import mongoose from "mongoose";
import asyncHandler from "../utils/asynchandler.js";
import ApiError from "../utils/apierror.js";
import ApiResponse from "../utils/apiresponse.js";
import { Transaction } from "../models/transaction.model.js";
import { LedgerEntry } from "../models/ledgerentry.model.js";
import * as ledger from "../services/ledger.service.js";

const respond = (res, { transaction, replayed }, message) => {
  if (replayed) res.set("Idempotent-Replayed", "true");
  const status = replayed ? 200 : 201;
  return res.status(status).json(new ApiResponse(status, transaction, replayed ? "Duplicate request: returning original result" : message));
};

export const deposit = asyncHandler(async (req, res) => {
  const result = await ledger.deposit({
    user: req.user, ...req.body, key: req.idempotencyKey,
  });
  return respond(res, result, "Deposit successful");
});

export const withdraw = asyncHandler(async (req, res) => {
  const result = await ledger.withdraw({
    user: req.user, ...req.body, key: req.idempotencyKey,
  });
  return respond(res, result, "Withdrawal successful");
});

export const transfer = asyncHandler(async (req, res) => {
  const result = await ledger.transfer({
    user: req.user, ...req.body, key: req.idempotencyKey,
  });
  return respond(res, result, "Transfer successful");
});

export const getTransaction = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid transaction id");

  const transaction = await Transaction.findOne({ _id: id, initiatedBy: req.user._id });
  if (!transaction) throw new ApiError(404, "Transaction not found");

  const entries = await LedgerEntry.find({ transaction: id });
  return res.status(200).json(new ApiResponse(200, { transaction, entries }, "Transaction fetched"));
});