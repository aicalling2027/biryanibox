# Payment System Integration

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [payments.js](file://biryanibox-backend/routes/payments.js)
- [razorpayService.js](file://biryanibox-backend/services/razorpayService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [razorpay.js](file://biryanibox-frontend/src/utils/razorpay.js)
- [README.md](file://biryanibox-backend/README.md)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction
This document explains the payment system integration for Biryani Box, focusing on how online payments are created, verified, and reconciled with orders using Razorpay. It covers both backend and frontend responsibilities, database models, security checks, webhook handling, and error flows. The goal is to make the end-to-end flow understandable for developers and operators without requiring deep prior knowledge of the codebase.

## Project Structure
The payment integration spans three main areas:
- Backend Express routes that create provider sessions, verify signatures, query order payment status, and handle webhooks.
- A Razorpay service layer that performs HTTP calls, computes HMAC signatures, and validates webhooks.
- Frontend checkout UI that collects customer input, opens the Razorpay modal, and posts verification results back to the server.

```mermaid
graph TB
subgraph "Frontend"
FE_Checkout["Checkout.jsx"]
FE_Razorpay["utils/razorpay.js"]
end
subgraph "Backend"
BE_Payments["routes/payments.js"]
BE_Service["services/razorpayService.js"]
BE_Schema["prisma/schema.prisma"]
BE_Checkout["routes/checkout.js"]
end
subgraph "External"
RP_API["Razorpay API"]
end
FE_Checkout --> BE_Payments
FE_Checkout --> FE_Razorpay
FE_Razorpay --> RP_API
BE_Payments --> BE_Service
BE_Payments --> BE_Schema
BE_Service --> RP_API
BE_Checkout --> BE_Schema
```

**Diagram sources**
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)

**Section sources**
- [README.md:1-163](file://biryanibox-backend/README.md#L1-L163)

## Core Components
- Payments route: Creates a Razorpay order session, verifies checkout signature, returns order payment status, and processes webhooks.
- Razorpay service: Encapsulates API calls, Basic auth, HMAC verification for checkout and webhooks, and error normalization.
- Checkout route: Computes final totals, determines payment method, creates orders atomically, and sets initial payment status.
- Frontend Checkout page: Collects delivery details, spice preferences, coupons, and orchestrates the Razorpay modal and verification.
- Razorpay utility: Lazily loads the Razorpay script, opens the modal, and returns the signed payload or dismissal result.
- Database schema: Defines Order fields for payment tracking and a dedicated Payment model for provider records.

Key responsibilities:
- Server-side amount authority: Amounts always come from the Order row, never from client input.
- Signature verification: Both checkout callback and webhook payloads are validated before state changes.
- Idempotency and retries: Reusing existing provider orders and safe transitions prevent duplicate charges.
- Transactional integrity: Order creation, item insertion, stock deduction, and loyalty updates occur within a single transaction.

**Section sources**
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)

## Architecture Overview
The payment flow follows a strict separation between client and server trust boundaries. The client never decides the charge amount; it only initiates a session and submits a signed payload. The server authorizes the request, verifies cryptographic signatures, reconciles with the provider, and updates both Payment and Order records atomically.

```mermaid
sequenceDiagram
participant Client as "Checkout.jsx"
participant FE as "utils/razorpay.js"
participant API as "payments.js"
participant Svc as "razorpayService.js"
participant DB as "Prisma (Order/Payment)"
participant RP as "Razorpay API"
Client->>API : POST /api/payments/create {order_id}
API->>DB : Load Order (amount authoritative)
API->>Svc : Create provider order (paise)
Svc->>RP : POST /orders
RP-->>Svc : Provider order id
Svc-->>API : Provider order
API->>DB : Upsert Payment (created)
API-->>Client : Session {key_id, razorpay_order_id, amount, currency, order}
Client->>FE : openRazorpayCheckout(session)
FE->>RP : Open modal
RP-->>FE : Signed payload or failure
FE-->>Client : {razorpay_order_id, razorpay_payment_id, razorpay_signature}
Client->>API : POST /api/payments/verify {payload}
API->>Svc : Verify checkout signature
Svc-->>API : true/false
API->>RP : Fetch payment by id
RP-->>API : Payment entity
API->>DB : Update Payment (paid) + Order (payment_status=paid)
API-->>Client : Verified result
RP-->>API : Webhook events (captured/refund)
API->>DB : Update Payment/Order based on event
```

**Diagram sources**
- [payments.js:34-200](file://biryanibox-backend/routes/payments.js#L34-L200)
- [payments.js:233-318](file://biryanibox-backend/routes/payments.js#L233-L318)
- [razorpayService.js:71-103](file://biryanibox-backend/services/razorpayService.js#L71-L103)
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)
- [razorpay.js:59-100](file://biryanibox-frontend/src/utils/razorpay.js#L59-L100)

## Detailed Component Analysis

### Payments Route
Responsibilities:
- Authorize customers to pay only their own orders.
- Derive amount from the Order row and convert rupees to paise once.
- Reuse an existing provider order if a session was already created.
- Create a Payment record and return a session for the frontend.
- Verify the checkout signature, reconcile with the provider, and update Payment and Order atomically.
- Expose a read-only endpoint for payment status.
- Process webhooks for captured, failed, and refund events.

Security and correctness highlights:
- Amount authority: The server reads `order.total` and converts to paise; client values are ignored.
- Signature verification: HMAC-SHA256 over `razorpay_order_id|razorpay_payment_id`.
- Provider reconciliation: Fetches the actual payment to confirm amount and capture state.
- Safe transitions: Prevents downgrading a paid order on failures; uses transactions for consistency.
- Webhook ordering: Mounted with raw body parsing before JSON middleware so HMAC is computed over exact bytes.

Error handling:
- 404 when order is missing.
- 403 when the user cannot pay the order.
- 409 for cancelled or already-paid orders.
- 400 for invalid signatures or mismatched amounts.
- 402 when the provider reports an incomplete payment.
- 503 when webhook secret is not configured; 500 for processing errors.

```mermaid
flowchart TD
Start(["POST /create"]) --> LoadOrder["Load Order by id"]
LoadOrder --> Found{"Order found?"}
Found -- No --> NotFound["404 Not Found"]
Found -- Yes --> Auth["Authorize customer"]
Auth --> Allowed{"Authorized?"}
Allowed -- No --> Forbidden["403 Forbidden"]
Allowed -- Yes --> StateCheck{"Cancelled or Paid?"}
StateCheck -- Cancelled --> ConflictCancel["409 Cancelled"]
StateCheck -- Paid --> ConflictPaid["409 Already Paid"]
StateCheck -- OK --> Amount["Convert total to paise"]
Amount --> Positive{"Amount > 0?"}
Positive -- No --> BadAmount["400 Nothing to pay"]
Positive -- Yes --> Existing{"Existing 'created' session?"}
Existing -- Yes --> Reuse["Reuse provider order"]
Existing -- No --> CreateProvider["Create provider order"]
CreateProvider --> UpsertPayment["Upsert Payment (created)"]
Reuse --> ReturnSession["Return session"]
UpsertPayment --> ReturnSession
ReturnSession --> End(["Response"])
```

**Diagram sources**
- [payments.js:34-112](file://biryanibox-backend/routes/payments.js#L34-L112)

**Section sources**
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)

### Razorpay Service Layer
Responsibilities:
- Provide configuration checks for API keys and webhook secret.
- Build Basic auth headers and call the Razorpay REST API with timeouts.
- Normalize provider errors into structured objects with codes and messages.
- Create provider orders and fetch payment details.
- Verify checkout signature and webhook signature using HMAC-SHA256.

Design notes:
- Avoids SDK dependency by using native fetch and crypto.
- Uses constant-time comparison for signatures.
- Distinguishes network, provider, and configuration errors with explicit codes.

**Section sources**
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

### Checkout Route
Responsibilities:
- Validate cart items and menu availability.
- Compute subtotal, gift card usage, coupon discount, and dynamic delivery fee.
- Determine payment method: cash, gift card, mixed, or gateway-backed methods.
- Create order and items inside a transaction, deduct ingredient stock, and award loyalty points.
- Set initial payment status: `cod` for cash, `unpaid` for gateway payments.

Integration with payments:
- Gateway payments remain `unpaid` until `/api/payments/verify` confirms the signature and provider state.
- Cash orders are immediately marked `cod`, bypassing online verification.

**Section sources**
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)

### Frontend Checkout Page
Responsibilities:
- Collect order type, delivery address, notes, knock preference, spice level, special instructions, and reward coupons.
- Call the checkout endpoint to place the order.
- For non-cash methods, create a payment session and open the Razorpay modal.
- Submit the signed payload to `/api/payments/verify`.
- Display success, pending, or failed states and allow retry.

User experience considerations:
- Closing the modal leaves the order intact; the success screen offers a retry.
- Delivery pricing is debounced and shown inline.
- Coupon application is immediate; backend validation remains authoritative.

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)

### Frontend Razorpay Utility
Responsibilities:
- Lazily load the Razorpay global script and cache it.
- Handle race conditions where the global disappears after a hard reload.
- Open the modal with server-provided session data.
- Resolve with the signed payload or `{ dismissed: true }`; reject on gateway failure.

Reliability patterns:
- Single script injection guard.
- Promise settling ensures one outcome even if multiple callbacks fire.
- Clear error messages for network or loading failures.

**Section sources**
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)

### Data Model and Relationships
The payment domain centers around two models:
- Order: Holds business totals, payment method, and payment status.
- Payment: Stores provider identifiers, amount in paise, signature, method, and lifecycle status.

Relationships:
- One Payment per Order via unique constraints.
- Optional User linkage for auditability.
- Cascade delete on Payment when its Order is removed.

```mermaid
erDiagram
ORDER {
string id PK
string order_number UK
float subtotal
float total
string status
string payment_method
string payment_status
datetime paid_at
}
PAYMENT {
string id PK
string order_id UK FK
string user_id
string provider
string provider_order_id UK
string provider_payment_id UK
string signature
int amount
string currency
string status
string method
datetime verified_at
}
ORDER ||--o| PAYMENT : "has one"
```

**Diagram sources**
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)

**Section sources**
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)

## Dependency Analysis
The payment subsystem depends on:
- Prisma client for Order and Payment queries and transactions.
- Razorpay service for provider interactions and signature verification.
- Frontend utilities for script loading and modal orchestration.
- Checkout route for order creation and initial payment status determination.

```mermaid
graph LR
CheckoutJSX["Checkout.jsx"] --> PaymentsRoute["payments.js"]
CheckoutJSX --> RazorpayUtil["utils/razorpay.js"]
RazorpayUtil --> RazorpayAPI["Razorpay API"]
PaymentsRoute --> RazorpayService["razorpayService.js"]
PaymentsRoute --> Prisma["Prisma (Order/Payment)"]
RazorpayService --> RazorpayAPI
CheckoutRoute["checkout.js"] --> Prisma
```

**Diagram sources**
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)

**Section sources**
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)

## Performance Considerations
- Lazy script loading: The Razorpay script is loaded only when needed and cached to avoid duplicate injections.
- Debounced pricing: Delivery fee calculation is throttled to reduce unnecessary API calls while typing.
- Minimal network calls: The server reuses existing provider orders to avoid creating abandoned sessions.
- Transactional writes: Order creation, item insertion, stock deduction, and loyalty updates are grouped in a single transaction to reduce round-trips and ensure consistency.
- Timeout protection: Provider calls use a timeout to avoid hanging requests under poor connectivity.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- “Razorpay is not configured”: Ensure environment variables for key ID and secret are set.
- “Webhook secret is not configured”: Configure the webhook secret; otherwise, the webhook endpoint returns 503.
- “Signature verification failed”: Check that the correct webhook secret and checkout secret are used; verify HMAC computation matches the expected format.
- “Payment does not match this order”: The provider payment amount or order id differs from the stored session; restart the payment flow.
- “Payment is not complete yet”: The provider has not finalized capture; prompt the user to retry after a short delay.
- “Could not reach Razorpay”: Network or DNS issue; check connectivity and retry.
- Duplicate or abandoned sessions: The create endpoint reuses an existing ‘created’ session with the same amount; no new provider order is minted.

Operational tips:
- Inspect the Payment record’s `status`, `error_code`, and `error_message` for diagnostics.
- Use the order payment status endpoint to reflect pending vs paid states in the UI.
- Confirm webhook mounting order: raw body parsing must precede JSON parsing so HMAC is computed over exact bytes.

**Section sources**
- [payments.js:34-200](file://biryanibox-backend/routes/payments.js#L34-L200)
- [payments.js:233-318](file://biryanibox-backend/routes/payments.js#L233-L318)
- [razorpayService.js:29-69](file://biryanibox-backend/services/razorpayService.js#L29-L69)

## Conclusion
The payment integration enforces strong security and consistency by keeping monetary authority on the server, verifying all provider responses cryptographically, and updating related records atomically. The frontend focuses on user experience and reliable modal handling, while the backend coordinates provider sessions, signature verification, and reconciliation through well-defined endpoints and a lean service layer. With proper configuration and monitoring, this design supports robust online payments for dine-in, pickup, and delivery orders.

[No sources needed since this section summarizes without analyzing specific files]