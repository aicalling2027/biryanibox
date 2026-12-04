# Checkout Page

<cite>
**Referenced Files in This Document**
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [addresses.js](file://biryanibox-backend/routes/addresses.js)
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
9. [Security and Compliance](#security-and-compliance)
10. [Conclusion](#conclusion)

## Introduction
This document explains the Checkout page component and its end-to-end flow: order review, delivery address management, payment method selection, dynamic delivery pricing, validation, order submission, confirmation, and error handling. It also documents integration with backend checkout, delivery pricing, and address APIs, including how totals are calculated and how sensitive data is handled securely.

## Project Structure
The checkout experience spans a React frontend page, an API client layer, and backend routes plus a pricing service.

```mermaid
graph TB
subgraph "Frontend"
FC["Checkout.jsx"]
FA["api.js"]
end
subgraph "Backend"
RC["routes/checkout.js"]
RP["routes/deliveryPricing.js"]
RS["services/deliveryPricingService.js"]
RA["routes/addresses.js"]
end
FC --> FA
FA --> RC
FA --> RP
FA --> RA
RC --> RS
RP --> RS
```

**Diagram sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)

## Core Components
- Checkout page: multi-step UI for order details, delivery/pickup mode, coupon application, payment method selection, and order confirmation.
- API client: centralized HTTP wrapper with token injection, 401 handling, and typed endpoints for checkout, addresses, and delivery pricing.
- Backend checkout route: validates cart, applies discounts, computes final total, persists order atomically, awards loyalty points, and creates delivery records when applicable.
- Delivery pricing service: calculates fees using Google Distance Matrix or Haversine fallback, enforces distance caps, peak/late-night surcharges, small-order fees, free-delivery thresholds, and surge multipliers.
- Address management API: CRUD for user-scoped saved addresses with default flagging and normalized address line generation.

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:161-166](file://biryanibox-frontend/src/services/api.js#L161-L166)
- [api.js:272-279](file://biryanibox-frontend/src/services/api.js#L272-L279)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)
- [checkout.js:21-80](file://biryanibox-backend/routes/checkout.js#L21-L80)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [addresses.js:26-100](file://biryanibox-backend/routes/addresses.js#L26-L100)

## Architecture Overview
The checkout flow integrates UI state, API calls, and server-side business logic.

```mermaid
sequenceDiagram
participant U as "User"
participant C as "Checkout.jsx"
participant A as "api.js"
participant D as "deliveryPricing.js"
participant S as "deliveryPricingService.js"
participant X as "checkout.js"
U->>C : Enter delivery address / select payment
C->>A : POST /delivery-pricing/calculate(destination, subtotal)
A->>D : Route to calculate endpoint
D->>S : calculateDeliveryPrice()
S-->>D : {distance, duration, deliveryFee, breakdown}
D-->>A : {success, data}
A-->>C : Pricing result
U->>C : Submit order
C->>A : POST /checkout(payload)
A->>X : Process checkout
X->>S : calculateDeliveryPrice() (final fee)
X->>X : Validate cart, stock, discounts
X->>X : Create order + items, deduct stock, award points
X-->>A : {order, delivery, discount_summary}
A-->>C : Success response
C->>C : Show confirmation screen
```

**Diagram sources**
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)
- [deliveryPricing.js:39-61](file://biryanibox-backend/routes/deliveryPricing.js#L39-L61)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)

## Detailed Component Analysis

### Checkout Page Component
Responsibilities:
- Manage step-based UI and form state for delivery address, notes, knock preference, and payment method.
- Load available reward coupons for the authenticated user.
- Debounced calculation of delivery fee when address changes.
- Order summary sidebar with itemized costs, dynamic delivery fee, coupon discount, and grand total.
- Submission payload includes payment method, order type, optional delivery fields, and discount fields.
- On success, show confirmation with order number, loyalty points earned, and coupon redemption notice.

Validation rules on the frontend:
- Delivery orders require a non-empty delivery address before submission.
- Form uses HTML required attributes for address input.
- Error messages are displayed from API responses or local checks.

Order summary calculations:
- Subtotal from cart context.
- Delivery fee shown dynamically; added only for delivery orders.
- Coupon discount subtracted if applied.
- Grand total computed as max(0, subtotal + deliveryFee - couponDiscount).

Payment method selection:
- Card, UPI, Cash options presented; selection stored in state.
- Backend determines actual payment method and may override to mixed/gift_card when applicable.

```mermaid
flowchart TD
Start(["Open Checkout"]) --> Mode{"Order Type?"}
Mode --> |Delivery| Addr["Enter delivery address"]
Mode --> |Pickup| PickupInfo["Show pickup location info"]
Addr --> Calc["Debounced delivery pricing"]
Calc --> Summary["Render order summary"]
PickupInfo --> Summary
Summary --> Submit["Submit order"]
Submit --> Valid{"Address present?"}
Valid --> |No| Err["Show validation error"]
Valid --> |Yes| Call["POST /checkout"]
Call --> Done(["Show confirmation"])
```

**Diagram sources**
- [Checkout.jsx:18-44](file://biryanibox-frontend/src/pages/Checkout.jsx#L18-L44)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [Checkout.jsx:151-312](file://biryanibox-frontend/src/pages/Checkout.jsx#L151-L312)
- [Checkout.jsx:315-353](file://biryanibox-frontend/src/pages/Checkout.jsx#L315-L353)

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)

### Delivery Pricing Integration
Behavior:
- Frontend debounces address changes and calls the pricing endpoint with destination and subtotal.
- Backend route delegates to the pricing service which resolves distance via Google Distance Matrix or Haversine fallback.
- Service enforces configuration-driven rules: base price, per-km charge, peak/late-night surcharges, small-order fee, free-delivery threshold, surge multiplier, and maximum delivery distance.
- Errors include out-of-range destinations and network timeouts.

```mermaid
flowchart TD
In(["calculateDeliveryPrice(destination, orderValue)"]) --> Resolve["Resolve destination string"]
Resolve --> TryGoogle["Try Google Distance Matrix"]
TryGoogle --> |Success| UseGoogle["Use Google distance/duration"]
TryGoogle --> |Fail| LatLngCheck{"Coordinates provided?"}
LatLngCheck --> |Yes| Haversine["Haversine + road factor"]
LatLngCheck --> |No| DefaultEst["Default estimated values"]
UseGoogle --> Cap{"Within max_delivery_km?"}
Haversine --> Cap
DefaultEst --> Cap
Cap --> |No| OutOfRange["Return error with distanceKm"]
Cap --> |Yes| Compute["Compute base + distance + time charges"]
Compute --> Surge{"Surge active?"}
Surge --> |Yes| ApplySurge["Apply surge multiplier"]
Surge --> |No| SmallOrder["Apply small-order fee if below threshold"]
ApplySurge --> SmallOrder
SmallOrder --> Free{"Above free-delivery threshold?"}
Free --> |Yes| ZeroFee["Set deliveryFee = 0"]
Free --> |No| FinalFee["Round(rawFee + smallOrderFee)"]
ZeroFee --> Return(["Return pricing result"])
FinalFee --> Return
OutOfRange --> ReturnErr(["Return error object"])
```

**Diagram sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:77-96](file://biryanibox-backend/services/deliveryPricingService.js#L77-L96)
- [deliveryPricingService.js:98-111](file://biryanibox-backend/services/deliveryPricingService.js#L98-L111)
- [deliveryPricing.js:39-61](file://biryanibox-backend/routes/deliveryPricing.js#L39-L61)

**Section sources**
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)

### Address Management API
Capabilities:
- List, create, update, set default, and delete addresses scoped to the authenticated user.
- Normalizes structured fields into a single address_line while preserving individual components.
- Ensures only one default address per user by clearing previous defaults when a new one is set.

Usage in checkout:
- The checkout page accepts a freeform delivery address string for simplicity; saved addresses can be managed through this API elsewhere in the app.

```mermaid
classDiagram
class AddressesAPI {
+getAll()
+create(body)
+update(id, body)
+setDefault(id)
+delete(id)
}
class AddressModel {
+label
+street
+city
+state
+pincode
+type
+is_default
+address_line
}
AddressesAPI --> AddressModel : "persists"
```

**Diagram sources**
- [addresses.js:26-100](file://biryanibox-backend/routes/addresses.js#L26-L100)
- [api.js:272-279](file://biryanibox-frontend/src/services/api.js#L272-L279)

**Section sources**
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [api.js:272-279](file://biryanibox-frontend/src/services/api.js#L272-L279)

### Order Submission and Confirmation
Flow:
- Frontend builds payload with payment method, order type, delivery fields, and discount fields.
- Backend validates delivery address for delivery orders, loads cart, verifies menu availability and stock, applies gift card and reward coupon discounts, computes final total, and persists order atomically.
- Loyalty points are awarded based on final total; delivery record is created for delivery orders.
- Frontend shows confirmation with order number, loyalty points earned, and coupon redemption notice.

```mermaid
sequenceDiagram
participant F as "Checkout.jsx"
participant A as "api.js"
participant R as "checkout.js"
participant P as "deliveryPricingService.js"
F->>A : POST /checkout({payment_method, order_type, delivery_address, delivery_notes, knock_bell, coupon_code, coupon_discount})
A->>R : Route handler
R->>R : Validate delivery address and cart
R->>P : calculateDeliveryPrice(delivery_address, subtotal)
P-->>R : {deliveryFee, distanceKm}
R->>R : Apply gift card and reward coupon discounts
R->>R : Deduct stock, create order + items, award loyalty points
R-->>A : {order, delivery, discount_summary}
A-->>F : Success
F->>F : Show confirmation screen
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

**Section sources**
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)

## Dependency Analysis
Key dependencies:
- Checkout.jsx depends on api.js for checkout, delivery pricing, and users endpoints.
- api.js centralizes request handling, token injection, and error normalization.
- Backend checkout route depends on deliveryPricingService for fee computation and Prisma models for persistence.
- Delivery pricing route exposes calculation and config endpoints used by the frontend.
- Address management route provides CRUD operations scoped to the authenticated user.

```mermaid
graph LR
Checkout["Checkout.jsx"] --> APIClient["api.js"]
APIClient --> CheckoutRoute["routes/checkout.js"]
APIClient --> PricingRoute["routes/deliveryPricing.js"]
APIClient --> AddressesRoute["routes/addresses.js"]
CheckoutRoute --> PricingService["services/deliveryPricingService.js"]
PricingRoute --> PricingService
```

**Diagram sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)

## Performance Considerations
- Debounced delivery pricing reduces unnecessary API calls while typing.
- Google Distance Matrix has a timeout guard; fallback to Haversine ensures responsiveness.
- Atomic transaction prevents partial state updates during order creation.
- Avoid redundant re-renders by keeping pricing state minimal and clearing it when not needed.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Empty cart: Backend returns a clear message; ensure cart is populated before checkout.
- Menu item removed or unavailable: Validation fails early; refresh menu or remove invalid items.
- Insufficient stock: Backend rejects with specific ingredient shortage; adjust quantities or restock.
- Delivery out of range: Pricing service returns error with distance; inform customer or reduce order area.
- Network errors: API wrapper throws a descriptive error; verify server connectivity and environment variables.
- 401 unauthorized: Token cleared automatically; prompt user to log in again.

**Section sources**
- [api.js:25-69](file://biryanibox-frontend/src/services/api.js#L25-L69)
- [checkout.js:21-80](file://biryanibox-backend/routes/checkout.js#L21-L80)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)

## Security and Compliance
- Authentication: All checkout and pricing endpoints are protected; tokens are injected via headers.
- Authorization: Address and pricing config endpoints enforce ownership and role checks where applicable.
- Data minimization: Only necessary fields are sent to the backend; sensitive payment details are not transmitted directly in the payload.
- Encryption: UI indicates Stripe encryption standard; payment processing should use a certified provider’s SDK and never store raw card data.
- Transaction safety: Order creation, item insertion, stock deduction, and loyalty updates occur within a database transaction to maintain consistency.
- Input validation: Server-side validation guards against missing delivery addresses, invalid gift cards, and out-of-range deliveries.

**Section sources**
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricing.js:72-90](file://biryanibox-backend/routes/deliveryPricing.js#L72-L90)
- [addresses.js:26-100](file://biryanibox-backend/routes/addresses.js#L26-L100)

## Conclusion
The Checkout page orchestrates a robust, secure, and user-friendly ordering process. It integrates dynamic delivery pricing, comprehensive validation, atomic order persistence, and clear confirmation feedback. By following the documented flows and error-handling strategies, teams can maintain reliability, performance, and compliance throughout the checkout journey.

[No sources needed since this section summarizes without analyzing specific files]