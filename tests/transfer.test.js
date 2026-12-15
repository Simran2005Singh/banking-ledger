import { test } from "node:test";
import assert from "node:assert/strict";
import { call, uid, setupUser, balanceOf, fund } from "./helpers.js";

test("a transfer moves money between users and conserves the total", async () => {
  const a = await setupUser();
  const b = await setupUser();
  await fund(a.token, a.accountId, 50000);

  const res = await call("POST", "/transactions/transfer", {
    token: a.token,
    key: `tr-${uid()}`,
    body: { fromAccountId: a.accountId, toAccountId: b.accountId, amount: 20000 },
  });

  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(await balanceOf(a.token, a.accountId), 30000);
  assert.equal(await balanceOf(b.token, b.accountId), 20000);
});

test("a failed transfer rolls back completely", async () => {
  const a = await setupUser();
  await fund(a.token, a.accountId, 50000);

  const res = await call("POST", "/transactions/transfer", {
    token: a.token,
    key: `tr-${uid()}`,
    body: { fromAccountId: a.accountId, toAccountId: "64b000000000000000000000", amount: 10000 },
  });

  assert.equal(res.status, 404);
  assert.equal(await balanceOf(a.token, a.accountId), 50000);
});

test("a user cannot move money out of someone else's account", async () => {
  const a = await setupUser();
  const b = await setupUser();
  await fund(a.token, a.accountId, 50000);

  const res = await call("POST", "/transactions/withdraw", {
    token: b.token,
    key: `wd-${uid()}`,
    body: { accountId: a.accountId, amount: 1000 },
  });

  assert.equal(res.status, 404);
  assert.equal(await balanceOf(a.token, a.accountId), 50000);
});