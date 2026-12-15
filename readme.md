# Banking Ledger API

A REST API for a simple banking ledger, built with Node.js, Express, and MongoDB. Users can register, open accounts, deposit, withdraw, and transfer money. Every movement is recorded in an append-only ledger, and an integrity checker can prove at any time that the numbers add up.

The focus of this project is correctness: money must never be created, destroyed, overdrawn, or moved twice.

## Features

- JWT authentication with access and refresh tokens (refresh tokens rotate on every use)
- Accounts with ownership enforced inside every query
- Deposits, withdrawals, and transfers using MongoDB transactions
- Idempotency keys, so a retried request never moves money twice
- Append-only ledger with the resulting balance recorded on every entry
- Paginated, filterable transaction history
- Account statements (opening balance, totals, closing balance, monthly summary) built with aggregation pipelines
- Admin-only integrity check that verifies the whole ledger
- Input validation (Zod), security headers (Helmet), and rate limiting
- Automated tests for concurrency, idempotency, rollback, and authorization

## Tech stack

Node.js, Express, MongoDB (Atlas), Mongoose, JWT, bcrypt, Zod, Helmet, express-rate-limit, Node's built-in test runner.

## Data model

| Model | Purpose |
|---|---|
| User | Name, email, hashed password, role (`customer` or `admin`), refresh token |
| Account | Owner, unique account number, currency, balance (integer paise), status, version |
| Transaction | Type (deposit, withdrawal, transfer), from/to account, amount, idempotency key |
| LedgerEntry | One debit or credit against one account, with `balanceAfter`. Never updated or deleted |

## Design decisions

**Money is stored as integers.** All amounts are in paise (100 paise = 1 rupee). Floating point cannot represent decimal money exactly (`0.1 + 0.2 !== 0.3`), so the API never uses it.

**The ledger is append-only.** Ledger entries cannot be updated or deleted, enforced by model hooks. A mistake is corrected by adding a reversing entry, which keeps a full audit trail. An account's balance can always be recomputed from its entries.

**Overdrafts are prevented atomically.** Instead of reading a balance, checking it, and writing it back (which two simultaneous requests could both pass), a debit is a single conditional update: subtract the amount only if `balance >= amount`. The database resolves the race.

**Transfers are all-or-nothing.** The debit, the credit, the transaction record, and both ledger entries happen inside one MongoDB transaction. If any step fails, everything rolls back.

**Requests are idempotent.** Money endpoints require an `Idempotency-Key` header. The key is stored per user together with a hash of the request body. A repeat of the same request returns the original result, and the same key with a different body is rejected with `422`. A unique index handles the case where identical requests arrive at the same time.

**Authorization lives inside queries.** Accounts are fetched with `{ _id, owner: req.user._id }`, so someone else's account simply does not exist for you. Such requests return `404` rather than `403`, so account ids cannot be probed.

**Identity never comes from the request body.** The owner of an account and the initiator of a transaction come from the verified token. A user cannot choose their own role.

## API overview

All routes are prefixed with `/api/v1`. Routes marked "Auth" need a valid access token (cookie or `Authorization: Bearer <token>`). Money routes also need an `Idempotency-Key` header (8 to 64 characters: letters, digits, `-`, `_`).

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/health` | No | Server health check |
| POST | `/auth/register` | No | Create a user |
| POST | `/auth/login` | No | Log in, receive access and refresh tokens |
| POST | `/auth/refresh-token` | No | Rotate tokens using the refresh token |
| POST | `/auth/logout` | Yes | Invalidate the refresh token and clear cookies |
| GET | `/auth/me` | Yes | Current user |
| POST | `/accounts` | Yes | Open an account |
| GET | `/accounts` | Yes | List your accounts |
| GET | `/accounts/:id` | Yes | Account details and balance |
| GET | `/accounts/:id/entries` | Yes | Ledger entries (`page`, `limit`, `type`, `from`, `to`) |
| GET | `/accounts/:id/statement` | Yes | Statement for a period (`from`, `to`) |
| POST | `/transactions/deposit` | Yes | Deposit into your account |
| POST | `/transactions/withdraw` | Yes | Withdraw from your account |
| POST | `/transactions/transfer` | Yes | Transfer between accounts |
| GET | `/transactions/:id` | Yes | A transaction and its ledger entries |
| GET | `/admin/integrity-check` | Admin | Run the full ledger integrity check |

### Example: transfer

```http
POST /api/v1/transactions/transfer
Idempotency-Key: transfer-2026-0001
Content-Type: application/json

{
  "fromAccountId": "<your account id>",
  "toAccountId": "<recipient account id>",
  "amount": 20000,
  "reference": "Rent"
}
```

`amount` is in paise, so `20000` is ₹200.

## Getting started

### Prerequisites

- Node.js 18 or newer
- A MongoDB Atlas cluster (the free tier works). Transactions require a replica set, which Atlas provides.

### Setup

```bash
git clone <your-repo-url>
cd banking-ledger
npm install
cp .env.sample .env
```

Fill in `.env`:

| Variable | Description |
|---|---|
| `PORT` | Port to listen on (default 8000) |
| `NODE_ENV` | `development` or `production` |
| `MONGODB_URI` | Atlas connection string, including the database name |
| `CORS_ORIGIN` | Allowed frontend origin (use a real origin, not `*`, when using cookies) |
| `ACCESS_TOKEN_SECRET` | Long random string |
| `ACCESS_TOKEN_EXPIRY` | For example `1d` |
| `REFRESH_TOKEN_SECRET` | A different long random string |
| `REFRESH_TOKEN_EXPIRY` | For example `10d` |
| `DISABLE_RATE_LIMIT` | `true` only while running tests locally |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Run

```bash
npm run dev
```

### Create an admin

There is deliberately no API for this. In Atlas, open the `users` collection and set a user's `role` to `admin`.

## Testing

The tests call the running API, so start the server first (with `DISABLE_RATE_LIMIT=true`), then in a second terminal:

```bash
npm test
```

What the tests prove:

- 20 parallel withdrawals against an account with funds for 10 succeed exactly 10 times, and the balance ends at zero
- The same idempotency key sent 5 times in parallel moves money once
- A transfer moves money between users and conserves the total
- A transfer to a non-existent account rolls back completely
- A user cannot withdraw from someone else's account

## Integrity check

```bash
npm run integrity
```

The same check is available to admins at `GET /api/v1/admin/integrity-check`. It verifies that:

1. No account has a negative balance
2. Every account's balance equals its credits minus its debits
3. Every balance matches the `balanceAfter` of its latest entry
4. Every completed transaction produced exactly the ledger entries it should (a transfer has one debit and one credit of the same amount)
5. Money is conserved: the sum of all balances equals total deposits minus total withdrawals

## Project structure

```
src/
  index.js            entry point: connect DB, start server
  app.js              middleware and route mounting
  constants.js        enums
  db/                 database connection
  models/             Mongoose schemas
  controllers/        request handlers
  services/           ledger and integrity logic
  routes/             URL to controller mapping
  middlewares/        auth, validation, idempotency, rate limits, errors
  validators/         Zod schemas
  utils/              ApiError, ApiResponse, asyncHandler, helpers
  scripts/            verifyintegrity.js
tests/                concurrency and transfer tests
```

## Limitations and future work

- Single currency (INR); cross-currency transfers are rejected
- No frontend
- No account closure or freezing endpoints (the statuses exist in the model)
- No scheduled integrity checks or alerting
- Possible next steps: a PostgreSQL version, reversal endpoints, per-day transfer limits, audit logging
