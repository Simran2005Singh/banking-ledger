import mongoose from "mongoose";
import asyncHandler from "../utils/asynchandler.js";
import ApiError from "../utils/apierror.js";
import ApiResponse from "../utils/apiresponse.js";
import generateAccountNumber from "../utils/generateaccountnumber.js";
import { Account } from "../models/account.model.js";

const MAX_ACCOUNTS_PER_USER = 5;

export const openAccount = asyncHandler(async (req, res) => {
  const { currency } = req.body;

  const count = await Account.countDocuments({ owner: req.user._id });
  if (count >= MAX_ACCOUNTS_PER_USER) {
    throw new ApiError(400, `You can open at most ${MAX_ACCOUNTS_PER_USER} accounts`);
  }

  const accountNumber = await generateAccountNumber();

  // owner always comes from the token, never from the request body
  const account = await Account.create({
    owner: req.user._id,
    accountNumber,
    currency,
  });

  return res.status(201).json(new ApiResponse(201, account, "Account opened successfully"));
});

export const listMyAccounts = asyncHandler(async (req, res) => {
  const accounts = await Account.find({ owner: req.user._id }).sort({ createdAt: -1 });
  return res.status(200).json(new ApiResponse(200, accounts, "Accounts fetched"));
});

export const getAccountById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid account id");

  // filtering by owner = authorization check in the same query
  const account = await Account.findOne({ _id: id, owner: req.user._id });

  // 404 (not 403) so people can't discover which account ids exist
  if (!account) throw new ApiError(404, "Account not found");

  return res.status(200).json(new ApiResponse(200, account, "Account fetched"));
});