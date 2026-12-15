import { test } from "node:test";
import assert from "node:assert/strict";
import { call, uid, setupUser, balanceOf, fund } from "./helpers.js";

test("20 parallel withdrawals never overdraw the account", async () => {
  const { token, accountId } = await setupUser();
  await fund(token, accountId, 100000); // enough for exactly 10 withdrawals of 10000

  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      call("POST", "/transactions/withdraw", {
        token,
        key: `wd-${uid()}`,
        body: { accountId, amount: 10000 },
      })
    )
  );

  assert.equal(results.filter((r) => r.status === 201).length, 10);
  assert.equal(results.filter((r) => r.status === 422).length, 10);
  assert.equal(await balanceOf(token, accountId), 0);
});

test("the same Idempotency-Key sent 5 times in parallel moves money once", async () => {
  const { token, accountId } = await setupUser();
  const key = `dup-${uid()}`;

  const results = await Promise.all(
    Array.from({ length: 5 }, () =>
      call("POST", "/transactions/deposit", { token, key, body: { accountId, amount: 5000 } })
    )
  );

  results.forEach((r) => assert.ok([200, 201].includes(r.status), `unexpected status ${r.status}`));
  assert.equal(new Set(results.map((r) => r.json.data._id)).size, 1);
  assert.equal(await balanceOf(token, accountId), 5000);
});