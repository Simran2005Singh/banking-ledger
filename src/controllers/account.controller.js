import mongoose from "mongoose";
import asyncHandler from "../utils/asynchandler.js";
import ApiError from "../utils/apierror.js";
import ApiResponse from "../utils/apiresponse.js";
import generateAccountNumber from "../utils/generateaccountnumber.js";
import { Account } from "../models/account.model.js";
import { LedgerEntry } from "../models/ledgerentry.model.js";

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


const findOwnedAccount = async (req) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid account id");
  const account = await Account.findOne({ _id: id, owner: req.user._id });
  if (!account) throw new ApiError(404, "Account not found");
  return account;
};

export const getAccountEntries = asyncHandler(async (req, res) => {
  const account = await findOwnedAccount(req);
  const { page, limit, type, from, to } = req.validated.query;

  const filter = { account: account._id };
  if (type) filter.entryType = type;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lt = to;
  }

  const [entries, total] = await Promise.all([
    LedgerEntry.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("transaction", "type reference status"),
    LedgerEntry.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { entries, page, limit, total, totalPages: Math.ceil(total / limit) },
      "Entries fetched"
    )
  );
});
export const getStatement = asyncHandler(async (req, res) => {
  const account = await findOwnedAccount(req);
  const { from, to } = req.validated.query;

  // opening balance = balance after the last entry before the period
  const previous = await LedgerEntry.findOne({
    account: account._id,
    createdAt: { $lt: from },
  })
    .sort({ createdAt: -1, _id: -1 })
    .select("balanceAfter");
  const openingBalance = previous?.balanceAfter ?? 0;

  const match = { $match: { account: account._id, createdAt: { $gte: from, $lt: to } } };
  const sumIf = (type) => ({
    $sum: { $cond: [{ $eq: ["$entryType", type] }, "$amount", 0] },
  });

  const [totals] = await LedgerEntry.aggregate([
    match,
    {
      $group: {
        _id: null,
        totalCredits: sumIf("credit"),
        totalDebits: sumIf("debit"),
        count: { $sum: 1 },
      },
    },
  ]);

  const monthly = await LedgerEntry.aggregate([
    match,
    {
      $group: {
        _id: {
          year: { $year: { date: "$createdAt", timezone: "Asia/Kolkata" } },
          month: { $month: { date: "$createdAt", timezone: "Asia/Kolkata" } },
        },
        credits: sumIf("credit"),
        debits: sumIf("debit"),
        count: { $sum: 1 },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        credits: 1,
        debits: 1,
        count: 1,
      },
    },
  ]);

  const totalCredits = totals?.totalCredits ?? 0;
  const totalDebits = totals?.totalDebits ?? 0;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        accountNumber: account.accountNumber,
        period: { from, to },
        openingBalance,
        totalCredits,
        totalDebits,
        closingBalance: openingBalance + totalCredits - totalDebits,
        transactionCount: totals?.count ?? 0,
        monthly,
      },
      "Statement generated"
    )
  );
});