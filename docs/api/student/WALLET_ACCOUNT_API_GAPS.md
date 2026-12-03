# Student Wallet & Account — API gap requirements

**Purpose:** document the minimum data and business behavior the Frontend needs where the current Backend does not expose it. This is a gap specification for Backend review, not an implemented API contract. Endpoint names, routes, payment providers, and storage details are intentionally left for Backend design.

## Current support verified

- `GET /subscriptions/me` returns the authenticated user's current `walletBalanceVnd`, `walletCurrency`, and current subscription summary. The Student wallet uses this as its authoritative available balance.
- The Admin user detail data includes that user's wallet transaction ledger. Admin can adjust a wallet with a reason through the existing audited adjustment flow.
- `GET /auth/me` returns `avatarUrl`. `PUT /auth/me` accepts `displayName` and optional `avatarUrl`; this supports updating a URL, but does not upload or validate an image file.
- The Student API does not currently expose an owned transaction-history query, deposit request/payment instructions, payment status, or subscription/payment history.

## Common rules

- Resolve ownership from the authenticated principal on the server. Student requests must never select another user's wallet, deposit, subscription, or payment records by supplying a user ID.
- The server is authoritative for balances, ledger entries, payment state, subscription entitlement, and completion time. The Frontend must not calculate a new balance from a pending deposit or claim a payment succeeded before server confirmation.
- Amounts must include an explicit currency and use one documented canonical unit. Current wallet values are VND. Reject unsupported currencies and out-of-range amounts server-side.
- Mutating payment requests need idempotency protection so a retry or repeated click cannot create duplicate deposits or ledger credits.
- Return timestamps with an explicit timezone/UTC convention and stable pagination cursors or page metadata for history lists.

## 1. Student transaction history

The Student needs a paginated, authenticated view of the current account's ledger. A row should provide:

- Stable transaction ID and optional payment/deposit reference.
- Transaction type and direction.
- Amount and currency.
- Balance before and after the transaction, when stored by the ledger.
- Human-readable reason/description.
- Server-authoritative transaction status, only if the underlying transaction model has a real status.
- Creation/confirmation timestamp with timezone semantics.

The read capability should support server-side filtering by transaction type, status where available, and time range, plus stable sorting. A transaction-detail read should return the same owned record and any safe payment reference needed for support. Empty history must be distinguishable from a failed request. Do not synthesize status values for existing ledger entries that have no status field.

## 2. Wallet balance summary

The current available balance and currency are already supplied by `GET /subscriptions/me`; a second balance endpoint is not required solely to duplicate those fields. If the wallet UI is to show historical totals, the Backend must provide ledger-derived aggregates (or enough complete ledger data for an explicitly bounded calculation):

- Available balance and currency, with an `asOf` timestamp or equivalent snapshot meaning.
- Total confirmed credits and total confirmed debits for a clearly stated period or lifetime window.
- Optional count of pending deposits, kept separate from available balance.

Aggregates must be based on persisted, confirmed ledger entries and must use the same inclusion rules as transaction history. Pending deposits must never be included in available balance or confirmed totals.

## 3. Deposit request

The Backend needs a capability to create a deposit intent from an amount selected by the authenticated user. The server should validate amount limits, currency, eligibility, and payment method availability, then return a stable deposit/request ID, accepted amount/currency, creation time, expiry time, and initial state. Repeated requests with the same idempotency key must return the same intent or a safe conflict result.

The request must not itself credit the wallet. Wallet credit occurs only after the configured payment provider or trusted reconciliation process confirms the deposit and the server records the corresponding ledger transaction.

## 4. Payment instructions and QR

For a pending deposit, the Backend may provide payment instructions only when a configured provider supports them. The response needs a provider/method identifier, deposit reference, exact transfer amount and memo/reference, expiry, and a QR payload or short-lived image URL when available. The Backend must be the source of the payload and must define whether it is one-time and how long it remains valid.

Do not hardcode bank account details, provider credentials, QR contents, or transfer memos in Frontend code. Do not build a QR locally from invented payment information.

## 5. Payment status

The Backend needs an authenticated read capability for an owned deposit's current state and update time. The state model should distinguish at least pending, confirmed/succeeded, failed, expired, and cancelled where those transitions are supported. Document valid transitions and the server event that authorizes each one.

- Only a verified provider callback or trusted server-side reconciliation may transition a deposit to confirmed.
- A client refresh/poll must read status; it must not submit a “success” transition.
- Expiration and cancellation must not create wallet credits.
- A confirmed deposit must map to exactly one persisted wallet credit, with the transaction ID/reference available to the history view.

## 6. VIP subscription and payment history

`GET /subscriptions/me` supplies current subscription state but not the Student's historical subscription/payment records. The history capability should return owned records with:

- Stable subscription and payment/ledger references.
- Plan code/name as purchased, event type (purchase, renewal, change, cancellation, or refund where supported), and server status.
- Amount, currency, and payment method/reference when applicable.
- Start/end/effective timestamps and cancellation timing where applicable.
- A clear distinction between a subscription lifecycle event and a settled payment.

History must reflect server-confirmed state and be consistent with the wallet ledger. No payment record should be inferred from the currently active plan alone.

## 7. Avatar upload/update

The profile update operation already accepts an optional `avatarUrl`; no new URL-update capability is needed. What is missing is a safe upload capability for an image selected by the user. If implemented, it should specify:

- Accepted image MIME types, maximum file size/dimensions, and validation behavior.
- Authenticated ownership and safe storage/serving policy.
- Upload result metadata and the persisted avatar URL/reference returned by `GET /auth/me` and profile update responses.
- Replacement/removal behavior and cleanup policy for old assets.

Do not accept arbitrary remote URLs as proof of an uploaded image, expose storage credentials to the browser, or claim an upload succeeded before the Backend confirms the stored asset.

## Frontend behavior until these gaps are implemented

- Show current balance and subscription using the existing summary API.
- Keep deposit actions unavailable and explain that payment creation/instructions/status are not supported yet.
- Do not show fabricated transaction lists, totals, payment states, or subscription history.
- Continue displaying an existing avatar URL and editing the supported profile fields; do not present file upload as available.
