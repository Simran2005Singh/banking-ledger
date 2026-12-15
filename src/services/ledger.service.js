import mongoose from "mongoose";
import crypto from "node:crypto";
import ApiError from "../utils/apierror.js";
import { Account } from "../models/account.model.js";
import { Transaction } from "../models/transaction.model.js";
import { LedgerEntry } from "../models/ledgerentry.model.js";
import { ACCOUNT_STATUS, ENTRY_TYPE, TXN_TYPE, TXN_STATUS } from "../constants.js";

const hashPayload = (payload) =>
  crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");

// Subtract money only if the account is yours, active, and has enough balance.
// One atomic database operation, so no race condition is possible.
const debitAccount = async ({ accountId, ownerId, amount, session }) => {
  const updated = await Account.findOneAndUpdate(
    { _id: accountId, owner: ownerId, status: ACCOUNT_STATUS.ACTIVE, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
   { returnDocument: "after", session }
  );
  if (updated) return updated;

  // it failed, so work out why, to give a useful error
  const account = await Account.findOne({ _id: accountId, owner: ownerId }).session(session);
  if (!account) throw new ApiError(404, "Account not found");
  if (account.status !== ACCOUNT_STATUS.ACTIVE) throw new ApiError(403, `Account is ${account.status}`);
  throw new ApiError(422, "Insufficient funds");
};

// Add money. ownerId is passed for deposits (must be your account), omitted for transfer recipients.
const creditAccount = async ({ accountId, ownerId, amount, session }) => {
  const filter = { _id: accountId, status: ACCOUNT_STATUS.ACTIVE };
  if (ownerId) filter.owner = ownerId;

  const updated = await Account.findOneAndUpdate(
    filter,
    { $inc: { balance: amount } },
     { returnDocument: "after", session } 
  );
  if (!updated) throw new ApiError(404, "Account not found or not active");
  return updated;
};

const makeEntry = (account, transactionId, entryType, amount, balanceAfter) => ({
  account,
  transaction: transactionId,
  entryType,
  amount,
  balanceAfter,
});

// Wraps any money operation with: idempotency check -> database transaction -> replay handling
const runIdempotent = async ({ userId, key, payload, work }) => {
  const requestHash = hashPayload(payload);
  const findExisting = () => Transaction.findOne({ initiatedBy: userId, idempotencyKey: key });

  const replayOrConflict = (existing) => {
    if (existing.requestHash !== requestHash) {
      throw new ApiError(422, "Idempotency-Key was already used with a different request");
    }
    return { transaction: existing, replayed: true };
  };

  const existing = await findExisting();
  if (existing) return replayOrConflict(existing);

  const session = await mongoose.startSession();
  try {
    let transaction;
    await session.withTransaction(async () => {
      transaction = await work(session, requestHash);
    });
    return { transaction, replayed: false };
  } catch (err) {
    // two identical requests raced; the loser hits the unique index, so return the winner's result
    if (err?.code === 11000) {
      const winner = await findExisting();
      if (winner) return replayOrConflict(winner);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

export const deposit = ({ user, accountId, amount, reference, key }) =>
  runIdempotent({
    userId: user._id,
    key,
    payload: { type: TXN_TYPE.DEPOSIT, accountId, amount },
    work: async (session, requestHash) => {
      const [txn] = await Transaction.create(
        [{
          type: TXN_TYPE.DEPOSIT, toAccount: accountId, amount, reference,
          status: TXN_STATUS.COMPLETED, initiatedBy: user._id,
          idempotencyKey: key, requestHash,
        }],
        { session }
      );

      const account = await creditAccount({ accountId, ownerId: user._id, amount, session });

      await LedgerEntry.create(
        [makeEntry(account._id, txn._id, ENTRY_TYPE.CREDIT, amount, account.balance)],
        { session }
      );
      return txn;
    },
  });

export const withdraw = ({ user, accountId, amount, reference, key }) =>
  runIdempotent({
    userId: user._id,
    key,
    payload: { type: TXN_TYPE.WITHDRAWAL, accountId, amount },
    work: async (session, requestHash) => {
      const [txn] = await Transaction.create(
        [{
          type: TXN_TYPE.WITHDRAWAL, fromAccount: accountId, amount, reference,
          status: TXN_STATUS.COMPLETED, initiatedBy: user._id,
          idempotencyKey: key, requestHash,
        }],
        { session }
      );

      const account = await debitAccount({ accountId, ownerId: user._id, amount, session });

      await LedgerEntry.create(
        [makeEntry(account._id, txn._id, ENTRY_TYPE.DEBIT, amount, account.balance)],
        { session }
      );
      return txn;
    },
  });

export const transfer = ({ user, fromAccountId, toAccountId, amount, reference, key }) => {
  if (String(fromAccountId) === String(toAccountId)) {
    throw new ApiError(400, "Cannot transfer to the same account");
  }

  return runIdempotent({
    userId: user._id,
    key,
    payload: { type: TXN_TYPE.TRANSFER, fromAccountId, toAccountId, amount },
    work: async (session, requestHash) => {
      const [txn] = await Transaction.create(
        [{
          type: TXN_TYPE.TRANSFER, fromAccount: fromAccountId, toAccount: toAccountId,
          amount, reference, status: TXN_STATUS.COMPLETED, initiatedBy: user._id,
          idempotencyKey: key, requestHash,
        }],
        { session }
      );

      const from = await debitAccount({ accountId: fromAccountId, ownerId: user._id, amount, session });
      const to = await creditAccount({ accountId: toAccountId, amount, session });

      // throwing here rolls back the debit and the credit above
      if (from.currency !== to.currency) {
        throw new ApiError(400, "Cross-currency transfers are not supported");
      }

      await LedgerEntry.create(
        [
          makeEntry(from._id, txn._id, ENTRY_TYPE.DEBIT, amount, from.balance),
          makeEntry(to._id, txn._id, ENTRY_TYPE.CREDIT, amount, to.balance),
        ],
        { session, ordered: true }
      );
      return txn;
    },
  });
};