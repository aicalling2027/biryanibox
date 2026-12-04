# BiryaniBox — Repository Audit Report

**Date:** 2026-12-04
**Branch:** `main` (working tree kept intact; nothing committed or pushed)
**Scope:** `biryanibox-frontend` (Vite + React 18), `biryanibox-backend` (Express 4 + Prisma 6 / PostgreSQL), `AOTMS` (marketing site)
**Method:** static inspection of the files cited below, one production build, live API calls against `localhost:5000`, and browser verification against `localhost:5173`. No issue is reported from guesswork — every finding lists the file and line that proves it. No finding was exploited against a live deployment.

---

## 1. Severity summary

| Severity | Count | IDs |
| --- | --- | --- |
| High | 1 | A-01 |
| Medium | 4 | A-02 … A-05 |
| Low | 8 | A-06 … A-12, A-19 |
| Info / feature gaps | 7 | A-13 … A-18, A-20 |

---

## 2. Findings

### A-01 — High — Customer can set their own discount on `POST /api/orders`

**Files:** `biryanibox-backend/routes/orders.js:542-544`, `orders.js:651-659`; `biryanibox-frontend/src/pages/Cart.jsx:791-792`; `Checkout.jsx:121-122`

`createOrder` reads `coupon_discount` and `gift_card_discount` straight from the request body and only clamps them:

```js
const couponDiscount = isCustomer
  ? +Math.max(0, Math.min(parseFloat(rawCouponDiscount) || 0, subtotal)).toFixed(2)
  : 0;
const giftDiscount = isCustomer
  ? +Math.max(0, Math.min(parseFloat(rawGiftDiscount) || 0, subtotal - couponDiscount)).toFixed(2)
  : 0;
const total = +Math.max(0, subtotal - couponDiscount - giftDiscount + deliveryFee).toFixed(2);
```

Nothing checks that a coupon exists, that it is valid for this customer, or that a gift card with that balance was redeemed. `coupon_code` is accepted but never resolved, and there is no `Coupon` model in `prisma/schema.prisma`. `POST /api/checkout/process` does validate gift cards (`routes/checkout.js:118-121`), but the cart path in `Cart.jsx:806` calls `ordersAPI.create` / `createGuest` directly, so the validation is bypassable.

**Impact:** any self-registered `customer` account can post `coupon_discount: <subtotal>` and pay only the delivery fee. Direct revenue loss.

**Fix:** resolve the coupon and gift card server-side inside `createOrder` (look up the code, verify ownership/expiry/balance, decrement inside the same transaction that inserts the order). Ignore the amount fields from the body and recompute them. If coupons are not modelled yet, reject any non-zero discount with `400`.

---

### A-02 — Medium — No rate limiting or brute-force protection

**Files:** `biryanibox-backend/server.js:12-78` (all routers mounted with no limiter)

No `express-rate-limit` (or equivalent) anywhere in the backend. Affected surfaces: `/api/auth/login`, `/api/auth/verify-otp`, `/api/auth/forgot-password-otp`, and the unauthenticated customer endpoints `/api/orders`, `/api/orders/guest`, `/api/contact`, `/api/feedback`, `/api/reviews`.

**Impact:** 6-digit OTPs are accepted with no attempt budget (`routes/auth.js:273`, `:654`), so they can be brute-forced; guest ordering and contact forms can be spammed.

**Fix:** add a per-IP limiter (e.g. 10 requests / 15 min on auth, 60 / min on guests) and a per-user OTP attempt counter that invalidates the code after 5 failures.

---

### A-03 — Medium — CORS trusts every `*.vercel.app` origin, with credentials enabled

**File:** `biryanibox-backend/server.js:35`

```js
if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(clean)) return callback(null, true);
```

combined with `credentials: true` at line 39. Any Vercel-hosted site can therefore call the API from the browser with credentials.

**Impact:** low exploit value today (auth is a Bearer token stored in `localStorage`, not a cookie), but it widens the trusted boundary for no benefit and will become dangerous the moment cookie auth is introduced.

**Fix:** allow only the explicit production origins plus a `VERCEL_PREVIEW_PATTERN` env var that is unset in production.

---

### A-04 — Medium — OTPs generated with `Math.random()`

**File:** `biryanibox-backend/services/userService.js:64`

```js
otp_code: Math.floor(100000 + Math.random() * 900000).toString(),
```

`Math.random()` is not a CSPRNG and its internal state can be recovered from a few outputs.

**Impact:** predictable password-reset codes when combined with A-02.

**Fix:** `crypto.randomInt(100000, 1000000).toString()`.

---

### A-05 — Medium — Static imports defeat the existing chunk split

**Files:** `biryanibox-frontend/src/App.jsx:4-18`; `vite.config.js:10-42`

`manualChunks` already isolates `vendor-react` (148.8 kB), `vendor-ui` (146.3 kB), `dashboard` (386.5 kB), `home` (59.2 kB), `pos` (38.7 kB) and `auth` (8.2 kB), but every page is imported statically in `App.jsx`, so the browser must download the whole graph — including the staff Dashboard and POS — before the storefront renders. Measured build: `index` 338.58 kB (gzip 78.91), `dashboard` 394.80 kB (gzip 87.02), total JS ≈ 1.18 MB raw (~291 kB gzip).

**Impact:** every customer pays roughly 390 kB (87 kB gzip) of staff-only code on first visit.

**Fix:** `const Dashboard = React.lazy(() => import('./pages/Dashboard'))` (same for `Games`, `DeliveryDashboard`, `ProfileHub`) behind `<Suspense fallback={…}>`. The chunks already exist, so this is a two-line change per route with no config work.

---

### A-06 — Low — No security headers, oversized JSON limit

**File:** `biryanibox-backend/server.js:44`

`helmet` is not installed (zero references). `express.json({ limit: '10mb' })` is far above any legitimate payload — the largest request is a menu image upload, which goes through `multer`, not JSON.

**Fix:** add `helmet()`; drop the JSON limit to `100kb`.

---

### A-07 — Low — `express-validator` is a dependency that is never used

**File:** `biryanibox-backend/package.json:24`; zero imports across `routes/`, `middleware/`, `services/`.

Validation is hand-written per route (e.g. `orders.js:568-574`). The unused package adds install surface and implies a validation layer that does not exist.

**Fix:** remove it, or adopt it consistently.

---

### A-08 — Low — Mongoose-era branches left in the error handler

**File:** `biryanibox-backend/middleware/errorHandler.js:5-14`

`CastError`, error code `11000` and `ValidationError` are Mongoose/`mongodb` error shapes. Prisma throws `PrismaClientKnownRequestError` (`P2002`, `P2025`, …), so none of these branches can fire any more. `Object.keys(err.keyValue)` on line 9 would also throw if a Mongoose-style duplicate arrived without `keyValue`.

**Fix:** translate `P2002` → 409/400 and `P2025` → 404; delete the rest.

---

### A-09 — Low — JWT verification duplicated outside the middleware

**Files:** `biryanibox-backend/routes/giftCards.js:163`; `routes/Announcements.js:54`

Both call `jwt.verify(...)` by hand instead of `protect` / `optionalProtect` from `middleware/auth.js`. Both also skip the `prisma.user` lookup that the middleware performs, so a token for a deleted user still passes there.

**Fix:** move these endpoints onto `optionalProtect` and read `req.user`.

---

### A-10 — Low — Stray artifacts tracked in Git

| Path | Note |
| --- | --- |
| `biryanibox-backend/ipconfig` | captured `ipconfig` output, not source |
| `biryanibox-frontend/.env` | contains only `VITE_API_URL` (a public, build-time value — no secret leaked), but `.env` should not be tracked |

**Fix:** `git rm --cached` both; add `.env` (keeping `.env.example`) and `ipconfig` to `.gitignore`.

---

### A-11 — Low — No health endpoint

**File:** `biryanibox-backend/server.js:77`

`GET /` returns `{ status: 'ok' }` but it never touches the database, so a platform health check would report "healthy" while Prisma is disconnected.

**Fix:** add `GET /api/health` that runs `SELECT 1` and reports DB latency.

---

### A-12 — Low — Two marketing frontends in one repository

**Paths:** `AOTMS/` (own `package.json`, `src/`, frame pipeline) and `biryanibox-frontend/src/components/landing/*` (used by `pages/Home.jsx`).

Two independent implementations of the same brand surface will drift. This is flagged for a decision, not as a bug: confirm which one is canonical, then either retire the other or document the split (campaign site vs. app landing).

---

### A-13 — Info — Missing backend domains required by MasterPrompt

Verified absent from `prisma/schema.prisma` and `routes/`: `Refund`, `Supplier`, `AuditLog`, any QR-token model (only `reset_token` exists), and any Socket.IO gateway. `Payment` and `Order.payment_status` were added in Phase 12 — see A-15.

### A-14 — Info — No automated test suite

Zero `*.spec.*`, `*.test.*` and zero `playwright.config.*` outside `node_modules`; neither `playwright` nor `vitest`/`jest` is installed. All QA to date is manual and browser-driven (see `QA_REPORT.md`).

### A-15 — Info — Payment integrated in Phase 12; residual gaps

`services/razorpayService.js`, `routes/payments.js` and a `Payment` model (migration `20261204075842_razorpay_payments`) now cover provider order creation, signature verification and webhooks. `Order.payment_status` (`unpaid` / `paid` / `cod` / `failed` / `refunded`) records the money state separately from the chosen method, so a card order is no longer assumed paid just because it is not cash.

Still open:

- `RAZORPAY_WEBHOOK_SECRET` is not in the default env file, so `POST /api/payments/webhook` answers `503` until it is set. Card payments still settle through `POST /api/payments/verify` from the browser, so no money is missed — but a charge captured after the browser dies would not be reconciled until the secret exists.
- Refunds are only *recorded* when Razorpay posts a `refund.*` webhook. Nothing initiates one (A-20).
- `POST /api/payments/create` is write-capable and unauthenticated-allowed (guest orders), with no limiter — it inherits A-02.

### A-16 — Info — Real-time absent

Notifications are persisted rows (`utils/notify.js`) polled by the UI; there is no push channel.

### A-17 — Info — Guest tracker exposes the delivery amount

`GET /api/orders/track/:id` (`routes/orders.js:456-490`) returns `total` and item `unit_price` to anyone holding the (random, unguessable) order id. Acceptable for the table-QR use case, but worth a product decision if order links are ever shared.

### A-18 — Info — Two independent order pollers run on every route

**Files:** `biryanibox-frontend/src/context/OrderContext.jsx:91-96` (10 s, all routes, every signed-in role) and `src/pages/Games.jsx:55-78` (12 s, only when an active order exists). Neither pauses on `document.hidden`.

**Impact:** a background tab keeps hitting the API; on `/games` the two pollers can fire within 2 s of each other for the same order.

**Fix:** skip the tick when `document.hidden`, and have the Games strip reuse the context value instead of re-fetching.

---

### A-19 — Low — `eslint.config.js` cannot run

**Files:** `biryanibox-frontend/eslint.config.js:1-5`; `biryanibox-frontend/package.json:6-25`

The flat config imports `@eslint/js`, `globals`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` and `eslint/config`, but none of those packages are in `devDependencies`, `eslint` itself is not installed, and there is no `lint` script. `npx eslint .` fails with `ERR_MODULE_NOT_FOUND` before it lints a single file, so the config advertises a lint gate that does not exist.

**Fix:** add `eslint`, `@eslint/js`, `globals`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` to `devDependencies` plus a `"lint": "eslint ."` script — or delete the file if linting is not intended.

### A-20 — Info — No refund or payment-correction surface

**Files:** `biryanibox-backend/routes/payments.js`; `biryanibox-frontend/src/pages/Dashboard.jsx`

A `Payment` row becomes `refunded` only when Razorpay posts a `refund.*` webhook. There is no route that calls `POST /v1/payments/:id/refund`, and no staff control to refund, retry or manually mark an order paid — the dashboard can only display the badge. A disputed or double-charged order therefore needs a manual database edit.

---

## 3. Verified good practice (checked, not assumed)

- **JWT:** signed with `process.env.JWT_SECRET` and `expiresIn: process.env.JWT_EXPIRE`; both variables are present in the backend env file. No fallback secret (`services/userService.js:70-76`).
- **Passwords:** bcrypt, 10 salt rounds, compare failures mapped to "wrong password" rather than 500 (`userService.js:10-30`).
- **OTP:** timing-safe comparison via `safeEqual`, expiry enforced before acceptance (`routes/auth.js:273-278`).
- **Password reset:** tokens stored SHA-256-hashed with a 10-minute expiry (`auth.js:541-542`, `:588-592`).
- **SQL:** every `prisma.$queryRaw` in `services/reports/dashboardReports.js` is a tagged template (bound parameters). The single `$executeRawUnsafe` is in `scripts/archive/migrate-mongo.js`, which is not mounted.
- **Order pricing:** menu items are re-read from the database and prices recomputed server-side; unavailable/stale items are rejected with specific codes (`orders.js:592-630`). Item prices cannot be tampered with — only the discount fields can (A-01).
- **Guest ordering:** restricted to dine-in with a real `table_number` that must exist in `restaurant_tables` (`orders.js:585-590`, `:674-681`).
- **Role gates:** `/dashboard` and `/rider` are wrapped in `ProtectedRoute` with explicit allow-lists; the backend applies `protect` + `authorize` per route.
- **Error handler:** no stack traces returned to clients.
- **Secrets:** no API keys, passwords or tokens are tracked in Git.

Payment-specific (added in Phase 12):

- **Charge amount:** `POST /api/payments/create` ignores any client-supplied amount and sends `toPaise(order.total)` from the database row; an order outside the caller's ownership is rejected by `authorizeOrder`.
- **Signatures:** checkout replies are verified with HMAC-SHA256 over `${razorpay_order_id}|${razorpay_payment_id}` and `crypto.timingSafeEqual`; webhooks use a separate secret over the raw body, mounted with `express.raw` **before** `express.json()` so the bytes are unmodified.
- **Idempotency:** an existing `created` payment is reused instead of opening a second provider order; a duplicate `payment.captured` and a late `payment.failed` after `paid` are both no-ops; `create` on a paid order returns `409 ALREADY_PAID`. Every state change runs inside `prisma.$transaction`.
- **Key exposure:** only `RAZORPAY_KEY_ID` (public by design) reaches the browser. `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` stay server-side and are never returned by any route.

Two live defects were found and fixed while integrating payments:

- **Phantom service fee:** `Cart.jsx` added a client-only ₹2 `SERVICE_FEE`, so the cart displayed ₹17.60 while the order was stored and charged at ₹15.60. The fee and its summary row were removed; both cart and checkout now display only the amount the server returns.
- **"Prepaid" label on unpaid card orders:** the dispatch board derived prepaid from `payment_method !== 'cash'`. It now reads `payment_status` (added to the select in `routes/deliveries.js`) and shows `⚠ Payment not completed` when a card order was never confirmed.

---

## 4. Recommended fix order

1. **A-01** — server-side discount validation (revenue risk, small change).
2. **A-02 / A-04** — rate limiting + CSPRNG OTP (one dependency, two lines).
3. **A-05** — lazy-load staff routes (biggest user-facing performance win).
4. **A-03 / A-06** — CORS preview pattern, helmet, JSON limit.
5. **A-07 … A-12, A-19** — hygiene, in one small cleanup commit.
6. **`RAZORPAY_WEBHOOK_SECRET`** — set it in the backend env so `/api/payments/webhook` stops returning `503` (A-15).

## 5. Limits of this audit

Not exercised at runtime: Socket.IO (not integrated), database migration integrity on a fresh clone, and load behaviour above ~10 concurrent users. A-01 was confirmed by inspection of the request path, not by placing a discounted order.

Razorpay **was** exercised live against the test API during Phase 12: order creation and reuse, a forged signature, an unsigned webhook (`503`) and a signed `payment.captured` webhook were all run against `localhost:5000`, and the browser opened the real test-mode modal. Not exercised: an actual successful test-mode charge from the browser (the gateway's iframes cannot be driven by the automation harness), the refund path, and a deployment where `RAZORPAY_WEBHOOK_SECRET` is configured.
