import crypto from "node:crypto";

export const BASE = process.env.BASE_URL || "http://localhost:8000/api/v1";
export const uid = () => crypto.randomBytes(6).toString("hex");

export const call = async (method, path, { token, key, body } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(key && { "Idempotency-Key": key }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
   const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 1500) };
  }
  return { status: res.status, json };
};

export const setupUser = async () => {
  const email = `test-${uid()}@example.com`;
  const password = "password123";
  await call("POST", "/auth/register", { body: { fullName: "Test User", email, password } });
  const login = await call("POST", "/auth/login", { body: { email, password } });
  const token = login.json.data.accessToken;
  const acc = await call("POST", "/accounts", { token, body: {} });
  return { token, accountId: acc.json.data._id };
};

export const balanceOf = async (token, accountId) =>
  (await call("GET", `/accounts/${accountId}`, { token })).json.data.balance;

export const fund = (token, accountId, amount) =>
  call("POST", "/transactions/deposit", { token, key: `fund-${uid()}`, body: { accountId, amount } });