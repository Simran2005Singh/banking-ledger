import { Account, Transaction, LedgerEntry } from "../models/index.js";
import { ENTRY_TYPE, TXN_TYPE, TXN_STATUS } from "../constants.js";

const sumIf = (type) => ({ $sum: { $cond: [{ $eq: ["$entryType", type] }, "$amount", 0] } });
const countIf = (type) => ({ $sum: { $cond: [{ $eq: ["$entryType", type] }, 1, 0] } });

// [credits, debits, creditCount, debitCount] that a transaction must have produced
const expectedFor = (t) => {
  if (t.type === TXN_TYPE.DEPOSIT) return [t.amount, 0, 1, 0];
  if (t.type === TXN_TYPE.WITHDRAWAL) return [0, t.amount, 0, 1];
  return [t.amount, t.amount, 1, 1]; // transfer
};

export const runIntegrityChecks = async () => {
  const issues = [];

  // Check 1 and 2: each account's balance must equal credits minus debits,
  // and must match the balanceAfter of its latest entry
  const perAccount = await LedgerEntry.aggregate([
    { $sort: { account: 1, createdAt: 1, _id: 1 } },
    {
      $group: {
        _id: "$account",
        credits: sumIf(ENTRY_TYPE.CREDIT),
        debits: sumIf(ENTRY_TYPE.DEBIT),
        lastBalanceAfter: { $last: "$balanceAfter" },
      },
    },
  ]);
  const sums = new Map(perAccount.map((s) => [String(s._id), s]));
  const accounts = await Account.find().select("accountNumber balance").lean();

  for (const acc of accounts) {
    const s = sums.get(String(acc._id));
    const expected = s ? s.credits - s.debits : 0;

    if (acc.balance < 0) {
      issues.push({ check: "negative_balance", account: acc.accountNumber, balance: acc.balance });
    }
    if (acc.balance !== expected) {
      issues.push({ check: "balance_vs_entries", account: acc.accountNumber, balance: acc.balance, expected });
    }
    if (s && s.lastBalanceAfter !== acc.balance) {
      issues.push({ check: "balance_vs_last_entry", account: acc.accountNumber, balance: acc.balance, lastEntry: s.lastBalanceAfter });
    }
  }

  // Check 3: every completed transaction must have exactly the entries it should
  const perTxn = await LedgerEntry.aggregate([
    {
      $group: {
        _id: "$transaction",
        credits: sumIf(ENTRY_TYPE.CREDIT),
        debits: sumIf(ENTRY_TYPE.DEBIT),
        creditCount: countIf(ENTRY_TYPE.CREDIT),
        debitCount: countIf(ENTRY_TYPE.DEBIT),
      },
    },
  ]);
  const entriesByTxn = new Map(perTxn.map((e) => [String(e._id), e]));

  let transactionsChecked = 0;
  for await (const t of Transaction.find({ status: TXN_STATUS.COMPLETED }).lean().cursor()) {
    transactionsChecked++;
    const e = entriesByTxn.get(String(t._id)) ?? { credits: 0, debits: 0, creditCount: 0, debitCount: 0 };
    const [credits, debits, creditCount, debitCount] = expectedFor(t);
    if (e.credits !== credits || e.debits !== debits || e.creditCount !== creditCount || e.debitCount !== debitCount) {
      issues.push({ check: "transaction_entries", transaction: String(t._id), type: t.type, expected: { credits, debits }, actual: { credits: e.credits, debits: e.debits } });
    }
  }

  // Check 4: money is conserved. All balances = total deposits - total withdrawals
  const [bal] = await Account.aggregate([{ $group: { _id: null, total: { $sum: "$balance" } } }]);
  const byType = await Transaction.aggregate([
    { $match: { status: TXN_STATUS.COMPLETED, type: { $in: [TXN_TYPE.DEPOSIT, TXN_TYPE.WITHDRAWAL] } } },
    { $group: { _id: "$type", total: { $sum: "$amount" } } },
  ]);
  const totalOf = (type) => byType.find((x) => x._id === type)?.total ?? 0;
  const systemBalance = bal?.total ?? 0;
  const expectedSystem = totalOf(TXN_TYPE.DEPOSIT) - totalOf(TXN_TYPE.WITHDRAWAL);
  if (systemBalance !== expectedSystem) {
    issues.push({ check: "money_conservation", systemBalance, expected: expectedSystem });
  }

  return {
    ok: issues.length === 0,
    accountsChecked: accounts.length,
    transactionsChecked,
    issues,
    ranAt: new Date().toISOString(),
  };
};