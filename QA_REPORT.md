# BiryaniBox — Final QA Report

**Date:** 2026-12-04
**Build under test:** `biryanibox-frontend` @ `index-DbYG1c8u.js` (344.91 kB / 81.01 kB gzip) — `vite build` ✓ in 4.76 s (built after the Phase 12 payment edits)
**Backend under test:** Express on `:5000`, Prisma 6 / PostgreSQL, `node --watch`
**Browser:** Chrome (DevTools protocol), viewports 1440×1000, 1024×800, 390×844
**Rule applied:** nothing below is claimed without an executed check; each row names the evidence that was observed.

---

## 1. Build and runtime

| Check | Result | Evidence |
| --- | --- | --- |
| Frontend production build | **Pass** | `✓ built in 4.76s`; chunks: index 344.91 kB (81.01 gzip), dashboard 394.90 kB (87.08 gzip), vendor-react 152.42 kB, vendor-ui 149.86 kB, home 60.81 kB, pos 39.57 kB, vendor 38.35 kB, auth 8.34 kB |
| Backend listening | **Pass** | `GET /` → `{"message":"Biryani Box API Running","status":"ok"}`; `GET /api/payments/order/doesnotexist` → `404` (proof the payments router is mounted) |
| Backend modules load | **Pass** | `routes/payments.js`, `services/razorpayService.js` and `routes/deliveries.js` each import from Node without error |
| Dev server listening | **Pass** | `netstat` → `[::1]:5173 LISTENING` (pid 14056) |
| Prisma connectivity | **Pass** | `GET /api/orders/track/6dec2b7db8aa43a2a5adb23b` returned a live row from Postgres |

---

## 2. Functional tests executed this cycle

### TC-01 — Games module route and navigation (Phase 13)
`/games` renders the page shell, the three-tab `role="tablist"` and the footer.
**Pass.** Snapshot: `tab "TIC-TAC-TOE"`, `tab "MEMORY MATCH"`, `tab "BIRYANI QUIZ"`, `heading "A quick game between courses."`. `Games` link present in the navbar allow-list.

### TC-02 — Tic-tac-toe vs. house AI
Played to completion twice. House answered the centre opening with a corner in 420 ms; a scripted 5-move round ended `["O","X","X","X","X",".","O","O","O"]` with status `"The house takes this one. Rematch?"`.
**Pass.** `bb_game_scores` → `ttt:{"w":0,"l":1,"d":0}`.

### TC-03 — Memory match: mismatch, match, completion, best score
Scripted player over a shuffled deck.

- Mismatched probes → `stayedUp: []` (both cards flipped back after 760 ms).
- Matched probes → `stayedUp: [a,b]` (cards stayed face-up).
- Completion → status `"All pairs matched in 10 moves. New personal best!"`, pills `Pairs 6 / 6`, `Moves 10`, `10s`.
- Persistence → `memory:{"plays":1,"bestMoves":10,"bestSecs":10}`.

**Pass.**

### TC-04 — Biryani quiz: right and wrong feedback, best score
Five questions, Q2 answered wrong on purpose.

- Correct → `"Correct — that is the house answer."`
- Wrong → `"Not quite. It is Sealing the pot and cooking on low heat."`
- Final view → `4 / 5`, `"Solid. The dum respects you."`, `PERSONAL BEST 4 / 5`.
- Persistence → `quiz:{"plays":1,"best":4}`.

**Pass.**

### TC-05 — Order tracking continues while the customer plays
Seeded `bb_active_order` with live order `BOX-1796114938297` and reloaded `/games`. The strip rendered and polled `/api/orders/track` (12 s interval):

```
ORDER IN PROGRESS  #BOX-1796114938297  TRACK
PAST ESTIMATE      ETA 02:53 PM   4234 MIN 33 SEC   100%
```

Strip width 326 px inside a 390 px viewport, `scrollWidth === clientWidth`, no clipping; `bb_active_order` correctly retained because the order status is still `pending`. The `4234 min` figure is elapsed time since placement, which is the designed overdue display (`OrderCountdown.jsx:125`, `shownSec = done || overdue ? elapsedSec : remainingSec`) — not a defect.

**Pass.**

### TC-06 — Delivery ETA includes the ride
Ground truth `BOX-1796114938297`: `estimated_cooking_minutes: 20`, `distance_km: 5`, `created_at 2026-12-01T08:48:58Z`.
Rule `cook + max(5, ceil(km × 3))` → 20 + 15 = 35 min → **ETA 02:53 PM** (previously 02:38 PM, cook-only).
**Pass**, verified in the post-order banner, the inline cart tracker and the full-page tracker at all three viewports.

### TC-07 — Guest tracker payload
`GET /api/orders/track/6dec2b7db8aa43a2a5adb23b` now returns `estimated_cooking_minutes`, `cooking_started_at`, `cooking_completed_at`, `paid_at`, `served_at`, `distance_km` alongside the original fields — so guests (not just signed-in members) get the honest ETA.
**Pass** (live JSON response captured).

### TC-08 — Cart step rail on a phone
Six step labels no longer collide at 390 px; the rail shows icons plus the active step name; the overdue caption reads `PAST ESTIMATE` instead of an ellipsis.
**Pass.**

### TC-09 — Local state hygiene after testing
`bb_active_order`, `bb_game_scores` and `biryani_box_cart` were cleared; on the next mount the app re-seeds empty defaults (`[]`, zeroed records) and no active-order strip renders. `biryani_box_table` left untouched (QR session). Temp screenshots deleted. `git status` shows only intended source files plus the two new reports and pre-existing `.qoder/repowiki` churn — no stray test scripts.
**Pass.**

---

## 2b. Phase 12 — Razorpay payments

### TC-10 — Payments API against the live Razorpay test API

Guest dine-in order `BOX-1796371492899` (`81d5f16a1c104f138c71ffaa`) for table 1, total ₹15.60, created with `payment_status: unpaid`.

- `POST /api/payments/create` → provider order `order_U7tguQwoYkcAMQ`, `amount: 1560` paise, `key_id` returned. A second call returned the **same** provider order — no duplicate order, no second `Payment` row.
- `POST /api/payments/verify` with a forged signature → `400 SIGNATURE_MISMATCH`; the `Payment` row became `failed` and the order stayed `unpaid`.
- `POST /api/payments/webhook` with no `RAZORPAY_WEBHOOK_SECRET` configured → `503`.
- HMAC vectors checked directly in Node: correct checkout pair `true` / one-byte tamper `false`; correct webhook body `true` / tampered body `false`.
- With a temporary local webhook secret: a signed `payment.captured` body → `200 {success:true,received:true}`; `GET /api/payments/order/:id` → `paid`, method `upi`, provider payment id `pay_QATEST0000000001`.
- Duplicate `payment.captured` → `200`, no second write. A late `payment.failed` after `paid` → `200`, status stayed `paid` (no downgrade). `create` on the paid order → `409 ALREADY_PAID`.

**Pass.** The temporary secret was then removed from `.env` (24 lines, one `PORT`, no webhook secret), the server restarted, the webhook returned to `503`, and the QA orders plus `Payment` rows were deleted (payments table back to 0).

### TC-11 — Cart payment UX: gateway open, dismissal, failed verification, cash

Table session `biryani_box_table=1` with a seeded bucket in `biryani_box_table_carts`, CARD selected, contact filled.

- The **real Razorpay test-mode modal** opened over the success banner showing ₹15.60 with the customer's email prefilled (captured by screenshot). The banner behind it read `PAYMENT PENDING · ₹15.60` with a disabled `OPENING PAYMENT…`.
- Dismissal → the order was kept, and the panel offered `PAY NOW` with "Payment was not completed. You can pay now, or settle at the counter."
- A `handler()` response carrying a forged signature → server `400`, and the panel read "Payment could not be verified. Nothing was charged to this order." with `PAY NOW` re-enabled. That deliberate `400` was the only console entry.
- CASH → no `window.Razorpay` is constructed at all, no payment panel appears, and the stored order has `payment_status: cod` with no `Payment` row.

**Pass.** The modal's own Close / "Yes, exit" controls live in cross-origin iframes and do not accept synthetic clicks through this harness, so the dismissal and failure branches were driven with a stubbed `window.Razorpay` while the real modal opening was confirmed by screenshot. `Checkout.jsx` uses the same `runPayment` contract and the same server-amount rule; it is covered by the build and the API assertions above, not by a separate browser run.

### TC-12 — Payment panel at 1024 and 390

Same seeded card order, panel measured after submission:

| Viewport | H-overflow | Panel width | `PAY NOW` | Amount shown |
| --- | --- | --- | --- | --- |
| 1024×800 | none | 382 px | 36 px tall | `PAYMENT PENDING · ₹15.60` |
| 390×844 | none (`390 = 390`) | 277 px | full width | `PAYMENT PENDING · ₹15.60` |

The amount always comes from the server: it stays empty until `POST /api/payments/create` returns, then the paise value is divided by 100. Before that fix the cart displayed ₹17.60 — a client-only ₹2 `SERVICE_FEE` — while the order was stored and charged at ₹15.60; the fee and its summary row were removed from `Cart.jsx`.
**Pass.**

---

## 3. Responsive verification

| Viewport | H-overflow | Navbar | Games tabs | Board | Console |
| --- | --- | --- | --- | --- | --- |
| 1440×1000 | none (`scrollWidth 1425 = clientWidth 1425`) | 6 links + logo, 201 px logo→links gap | 3 × 371 px | 9 × 123 px | 0 errors |
| 1024×800 | none (`1009 = 1009`) | HOME, MENU, RESERVATIONS, GIFT CARDS, CATERING, GAMES all visible, no wrap | 3 × 307 px | 9 × 123 px | 0 errors |
| 390×844 | none (`390 = 390`) | hamburger, logo intact | 3 × 103 × 70 px, labels wrap to 2 lines, no clipping | 9 × 92 px | 0 errors |

Console at 390 after exercising all three games: 19 messages, **all** `[vite]` HMR debug lines plus the React DevTools info banner; no errors, no warnings, no failed requests.

Memory grid at 390: 3 columns × 92 px, 12 cards, `scrollWidth 390 = clientWidth 390`.

Payment panel re-checked at 1024 and 390 after a card order (TC-12): no horizontal overflow at either width, and the amount shown matched the 1560 paise the API was asked to charge.

---

## 4. MasterPrompt phase status

| Phase | Status | Note |
| --- | --- | --- |
| 0 Baseline & approval gate | Partial | Builds verified; hero baseline screenshots not captured as artefacts |
| 1 Repository audit | **Done** | `AUDIT_REPORT.md` |
| 2 Backend audit | **Done** | covered by `AUDIT_REPORT.md` |
| 3 Database audit | Partial | 31 models reviewed (incl. `Payment`); no fresh-clone migration run |
| 4 Security audit | Partial | findings A-01…A-20; no penetration testing |
| 5 Unused code cleanup | Not started | findings A-07, A-08, A-10 pending approval |
| 6 Design system | **Done** | scoped light theme on all 8 customer pages + `/games` |
| 7 Admin panel | Partial | `pages/Dashboard.jsx` covers several roles in one file |
| 8 Chef / kitchen panel | **Done** | kitchen routes + dashboard tabs |
| 9 Manager panel | Partial | inside `Dashboard.jsx`; no manager-only surface |
| 10 Waiter panel | **Done** | POS + table QR + reservations |
| 11 Customer panel | Partial | cart/checkout/history/profile/games done; rewards/leaderboard partial |
| 12 Payment (Razorpay) | **Done** | create/verify/webhook live-tested on the test API (TC-10); cart + checkout wired (TC-11); refunds recorded from webhooks only |
| 13 Customer games | **Done** | `/games`, three games, device records, live order strip |
| 14 Real-time (Socket.IO) | Not started | polling used instead |
| 15 Playwright automation | **Blocked** | dependency not installed |
| 16 End-to-end testing | Partial | manual browser runs only |
| 17 Performance | Partial | chunking exists; A-05 lazy-loading pending |
| 18 Production build & deploy | Partial | build green; deployment docs not written |

---

## 5. MasterPrompt deliverable matrix (22 items)

Done: 2 (backend improvements), 3 (Postgres verified), 6, 8, 10 Razorpay, 12 (customer games), 15 (light design system), 16 (responsive layouts), 19 (DB verification, partial).
Partial: 1, 4, 5, 7, 9, 11, 14, 20, 21, 22 (this report).
Missing / blocked: 13 (QR tokens), 11 real-time, 17 Playwright, 18 API tests.

---

## 6. Not executed (explicitly)

- Playwright / Vitest / any automated suite — not installed. `npx eslint` also fails (`ERR_MODULE_NOT_FOUND`); see A-19.
- A successful test-mode card charge driven from the browser — the modal opened and every failure branch was exercised, but its cross-origin iframes cannot be clicked through this harness, so the captured/paid state was produced with a signed webhook instead (TC-10).
- Refund initiation, and the `refund.*` webhook — no route or UI exists yet (A-20).
- Socket.IO notifications — not integrated.
- Lighthouse / Core Web Vitals audit — not run this cycle.
- Load or concurrency testing.
- Fresh-clone `prisma migrate deploy`.

No result in this report should be read as covering those areas.

---

## 7. Blockers that need a decision, not code

1. **Razorpay** — live on test keys. Still needed: `RAZORPAY_WEBHOOK_SECRET` in the backend env (until then `/api/payments/webhook` returns 503), production keys at deploy time, and a decision on whether refunds get their own model and admin control (A-20).
2. **QR tokens** — approval for a token/expiry column on `restaurant_tables` (today a QR is just `/?table=<number>`, so a screenshot of someone else's QR works).
3. **Playwright** — approval to add the dependency and browser binaries (~300 MB).
4. **A-01 discount fix** — needs a product decision on whether coupons are modelled as their own table or restricted to loyalty rewards.
