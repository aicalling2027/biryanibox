# POS Component

<cite>
**Referenced Files in This Document**
- [POS.jsx](file://biryanibox-frontend/src/components/POS.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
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
10. [Appendices](#appendices)

## Introduction
This document explains the Point of Sale (POS) component for in-store ordering, table management integration, order processing workflow, and staff interaction patterns. It covers how the POS composes menu selection, cart state, delivery pricing, payment method selection, and order submission. It also documents real-time order updates, kitchen order routing, payment-related status transitions, and extension points for customizing layouts, adding order types, integrating inventory systems, and adapting to restaurant-specific workflows.

## Project Structure
The POS feature spans a React frontend component, shared contexts for orders and cart state, backend order and kitchen routes, table management endpoints, and a dynamic delivery pricing service.

```mermaid
graph TB
subgraph "Frontend"
POS["POS.jsx"]
OrderCtx["OrderContext.jsx"]
CartCtx["CartContext.jsx"]
API["services/api.js"]
end
subgraph "Backend"
Orders["routes/orders.js"]
Kitchen["routes/kitchen.js"]
Tables["routes/tables.js"]
Pricing["services/deliveryPricingService.js"]
end
POS --> OrderCtx
POS --> API
OrderCtx --> API
API --> Orders
API --> Tables
API --> Pricing
Orders --> Pricing
Orders --> Kitchen
```

**Diagram sources**
- [POS.jsx:1-862](file://biryanibox-frontend/src/components/POS.jsx#L1-L862)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

**Section sources**
- [POS.jsx:1-862](file://biryanibox-frontend/src/components/POS.jsx#L1-L862)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

## Core Components
- POS interface: Menu grid, category tabs, order mode selector (dine-in, pickup, delivery), table picker, delivery form with auto-calculated distance and fee, mandatory payment method selection, confirmation modal, and success feedback.
- Order context: Centralizes menu loading, order creation, order list polling, ingredient sync, and customer notification toast.
- Cart context: Local per-table cart persistence, optional server cart sync for logged-in customers, and safe localStorage helpers.
- Backend order route: Validates items, resolves waiter, computes totals, deducts ingredients, notifies kitchen/staff, marks tables, and creates delivery records when applicable.
- Kitchen route: Manages stations, assignments, queue, shifts, and performance metrics.
- Tables route: Seeds tables, exposes available tables, supports waiter zone assignment, and status updates.
- Delivery pricing service: Calculates fees using Google Distance Matrix or Haversine fallback, applies peak/late-night surcharges, small-order fees, free-delivery thresholds, and surge multipliers.

**Section sources**
- [POS.jsx:84-862](file://biryanibox-frontend/src/components/POS.jsx#L84-L862)
- [OrderContext.jsx:6-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L6-L290)
- [CartContext.jsx:36-156](file://biryanibox-frontend/src/context/CartContext.jsx#L36-L156)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)
- [kitchen.js:40-286](file://biryanibox-backend/routes/kitchen.js#L40-L286)
- [tables.js:15-348](file://biryanibox-backend/routes/tables.js#L15-L348)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

## Architecture Overview
The POS is a client-side React component that composes UI state and calls shared contexts. The OrderContext handles API interactions for menu, orders, and ingredients. The POS layer adds delivery pricing, table selection, and payment method validation before calling createOrder. On the backend, orders.js validates input, persists orders and items, deducts ingredients, notifies relevant roles, and manages table status. Kitchen.js provides queue and station management. Tables.js exposes available tables and waiter zones. Delivery pricing is computed by a dedicated service used both from the frontend and backend.

```mermaid
sequenceDiagram
participant Staff as "POS Staff"
participant POS as "POS.jsx"
participant OC as "OrderContext.jsx"
participant API as "api.js"
participant ORD as "orders.js"
participant PRIC as "deliveryPricingService.js"
participant KITCH as "kitchen.js"
participant TBL as "tables.js"
Staff->>POS : Select menu items, choose order type
POS->>TBL : GET /tables/available
TBL-->>POS : Available tables
POS->>API : POST /delivery-pricing/calculate (delivery only)
API->>ORD : POST /delivery-pricing/calculate
ORD->>PRIC : calculateDeliveryPrice()
PRIC-->>ORD : {distance, duration, deliveryFee}
ORD-->>API : Pricing result
API-->>POS : Pricing result
Staff->>POS : Confirm order + select payment method
POS->>OC : createOrder(cart, table, user, null, deliveryParams)
OC->>API : POST /orders
API->>ORD : Create order, validate items, compute totals
ORD->>ORD : Deduct ingredients, notify chefs/managers/waiters/riders
ORD-->>API : Created order
API-->>OC : Order response
OC-->>POS : Success + notification
POS->>POS : Show success toast
```

**Diagram sources**
- [POS.jsx:124-267](file://biryanibox-frontend/src/components/POS.jsx#L124-L267)
- [OrderContext.jsx:118-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L118-L171)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)
- [deliveryPricingService.js:113-229](file://biryanibox-backend/services/deliveryPricingService.js#L113-L229)
- [tables.js:63-74](file://biryanibox-backend/routes/tables.js#L63-L74)

## Detailed Component Analysis

### POS Interface and Layout Customization
- Menu area: Category tabs include an “All” tab; items show availability and stock gating.
- Order mode toggle: Dine-In, Pickup, Delivery. Each mode changes form fields and validation rules.
- Table selection: For dine-in, loads available tables and allows refresh; VIP tables are highlighted.
- Delivery panel: Collects name, email, address, phone; debounced auto-calculation of distance and fee; notes field; arrival preference (ring bell or do not disturb).
- Payment method: Mandatory selection among Cash, Card, UPI; error shown if missing.
- Confirmation modal: Shows order type, items, delivery info, extra pickup items, payment badge, and total; confirms placement.
- Success feedback: Toast indicates order placed and next steps based on order type.

Customization guidance:
- Add new categories or reorder tabs by modifying the category extraction and tab rendering logic.
- Extend order types by adding a new mode, updating validation, and passing the correct order_type into deliveryParams.
- Customize layout by adjusting the grid classes and sidebar sections; ensure responsive behavior remains intact.

**Section sources**
- [POS.jsx:156-186](file://biryanibox-frontend/src/components/POS.jsx#L156-L186)
- [POS.jsx:431-524](file://biryanibox-frontend/src/components/POS.jsx#L431-L524)
- [POS.jsx:526-679](file://biryanibox-frontend/src/components/POS.jsx#L526-L679)
- [POS.jsx:681-728](file://biryanibox-frontend/src/components/POS.jsx#L681-L728)
- [POS.jsx:731-862](file://biryanibox-frontend/src/components/POS.jsx#L731-L862)

### Table Management Integration
- Loads available tables via API and preselects the first when none is chosen.
- Supports refresh to re-fetch table data.
- Displays VIP indicators and waiter hints where available.
- Backend seeds default tables and exposes endpoints for listing, filtering, and assigning waiters.

Integration details:
- Frontend uses tablesAPI.getAvailable to populate the table selector.
- Backend returns active tables with waiter relations and supports bulk zone assignment.

**Section sources**
- [POS.jsx:142-154](file://biryanibox-frontend/src/components/POS.jsx#L142-L154)
- [POS.jsx:483-523](file://biryanibox-frontend/src/components/POS.jsx#L483-L523)
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:63-74](file://biryanibox-backend/routes/tables.js#L63-L74)
- [tables.js:205-256](file://biryanibox-backend/routes/tables.js#L205-L256)

### Order Processing Workflow
- Validation: Ensures cart is non-empty, payment method selected, and delivery fields complete when required.
- Delivery pricing: Debounced calculation using backend pricing service; displays breakdown and free-delivery eligibility.
- Submission: Calls createOrder with resolved order_type, payment_method, and delivery parameters.
- Post-submission: Clears cart and fields, shows success toast, and triggers customer notification.

Backend processing:
- Validates items against menu, rejects stale or unavailable items.
- Computes subtotal, discounts, delivery fee, and final total.
- Resolves table number and waiter assignment.
- Persists order and items, deducts ingredients, updates loyalty counters, and notifies relevant roles.
- Marks dine-in tables occupied immediately; releases them on paid when no other active orders remain.

```mermaid
flowchart TD
Start(["POS Place Order"]) --> ValidateCart["Validate cart and payment method"]
ValidateCart --> |Invalid| ShowError["Show validation error"]
ValidateCart --> |Valid| DeliveryCheck{"Is delivery?"}
DeliveryCheck --> |Yes| CalcPricing["Auto-calculate distance & fee"]
CalcPricing --> PricingOK{"Pricing OK?"}
PricingOK --> |No| ShowPricingError["Show pricing error"]
PricingOK --> |Yes| SubmitOrder["Submit order via OrderContext"]
DeliveryCheck --> |No| SubmitOrder
SubmitOrder --> BackendCreate["Backend creates order + items"]
BackendCreate --> DeductStock["Deduct ingredients"]
DeductStock --> NotifyRoles["Notify chefs, managers, waiters, riders"]
NotifyRoles --> MarkTable["Mark dine-in table occupied"]
MarkTable --> SuccessToast["Show success toast"]
ShowError --> End(["Exit"])
ShowPricingError --> End
SuccessToast --> End
```

**Diagram sources**
- [POS.jsx:204-267](file://biryanibox-frontend/src/components/POS.jsx#L204-L267)
- [OrderContext.jsx:118-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L118-L171)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)

**Section sources**
- [POS.jsx:204-267](file://biryanibox-frontend/src/components/POS.jsx#L204-L267)
- [OrderContext.jsx:118-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L118-L171)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)

### Real-Time Order Updates
- Polling: OrderContext polls orders every 10 seconds to keep dashboards synchronized.
- Role-aware loading: Customers see their own history; staff see all orders filtered by role constraints.
- Status updates: updateOrderStatus merges full API responses and preserves items and delivery data.
- Live tracking: Backend exposes live order endpoint for customers including delivery rider location when applicable.

Extension points:
- Adjust polling interval for higher-frequency updates during peak hours.
- Use WebSocket or Server-Sent Events to replace polling for lower latency.

**Section sources**
- [OrderContext.jsx:56-89](file://biryanibox-frontend/src/context/OrderContext.jsx#L56-L89)
- [OrderContext.jsx:173-193](file://biryanibox-frontend/src/context/OrderContext.jsx#L173-L193)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

### Payment Processing Integration
- POS enforces mandatory payment method selection before confirmation.
- Backend stores payment_method on the order; mixed/gift card logic is applied when discounts are present.
- Status transitions allow waiter/manager/owner/delivery roles to mark orders paid, with time stamps recorded.
- Loyalty points are awarded on paid status.

Notes:
- Actual payment gateway integration is not implemented in these files; payment_method is metadata. Integrate external gateways around the status transition flow and receipt generation.

**Section sources**
- [POS.jsx:276-280](file://biryanibox-frontend/src/components/POS.jsx#L276-L280)
- [POS.jsx:780-800](file://biryanibox-frontend/src/components/POS.jsx#L780-L800)
- [orders.js:688-691](file://biryanibox-backend/routes/orders.js#L688-L691)
- [orders.js:1008-1018](file://biryanibox-backend/routes/orders.js#L1008-L1018)

### Kitchen Order Routing
- Immediate kitchen notification: Chefs receive notifications when orders are created.
- Chef acceptance: start_cooking sets chef_id, creates/updates ChefOrderAssignment, and advertises ETA.
- Completion: completed_cooking updates assignment to done, calculates cook time, and notifies relevant roles.
- Queue and stations: Kitchen routes expose queue, assignments, stations, shifts, leaderboard, and load metrics.

Routing specifics:
- Dine-in cooks are notified immediately; pickup/delivery cooks are notified and later routed to the delivery waiter and riders.
- Riders are notified when cooking starts for delivery orders; they can accept but cannot pick up until dispatched.

**Section sources**
- [orders.js:735-788](file://biryanibox-backend/routes/orders.js#L735-L788)
- [orders.js:947-991](file://biryanibox-backend/routes/orders.js#L947-L991)
- [orders.js:1020-1060](file://biryanibox-backend/routes/orders.js#L1020-L1060)
- [kitchen.js:114-176](file://biryanibox-backend/routes/kitchen.js#L114-L176)
- [kitchen.js:255-283](file://biryanibox-backend/routes/kitchen.js#L255-L283)

### Inventory System Integration
- Ingredient deduction: On order creation, recipes are looked up and ingredient stock is decremented proportionally.
- Menu availability: Items marked unavailable or out-of-stock are disabled in the POS grid.
- Stock updates: Context exposes functions to update menu stock and ingredient stock; backend endpoints support stock toggling and updates.

Extension guidance:
- Integrate with supplier APIs to auto-reorder when stock falls below min thresholds.
- Use financial metrics and cost-of-goods calculations to inform purchasing decisions.

**Section sources**
- [orders.js:715-726](file://biryanibox-backend/routes/orders.js#L715-L726)
- [POS.jsx:184-186](file://biryanibox-frontend/src/components/POS.jsx#L184-L186)
- [OrderContext.jsx:227-249](file://biryanibox-frontend/src/context/OrderContext.jsx#L227-L249)
- [api.js:88-108](file://biryanibox-frontend/src/services/api.js#L88-L108)

### Extending Functionality for Restaurant Workflows
- Adding new order types:
  - Add a new mode in the order type toggle.
  - Update validation and deliveryParams mapping.
  - Extend backend VALID_TRANSITIONS and status permissions if needed.
  - Update notifications and routing for the new type.
- Customizing POS layout:
  - Modify category tabs, item cards, and sidebar sections.
  - Keep responsive grid classes and ensure accessibility labels.
- Integrating with third-party services:
  - Replace payment_method metadata with actual gateway calls around status transitions.
  - Connect delivery pricing to external routing providers beyond Google Maps.
  - Hook inventory deductions to ERP or procurement systems.

**Section sources**
- [POS.jsx:466-524](file://biryanibox-frontend/src/components/POS.jsx#L466-L524)
- [POS.jsx:526-679](file://biryanibox-frontend/src/components/POS.jsx#L526-L679)
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

## Dependency Analysis
The POS depends on multiple layers:

```mermaid
graph LR
POS["POS.jsx"] --> OC["OrderContext.jsx"]
POS --> API["api.js"]
OC --> API
API --> ORD["orders.js"]
API --> TBL["tables.js"]
API --> PRIC["deliveryPricingService.js"]
ORD --> PRIC
ORD --> KITCH["kitchen.js"]
```

Key relationships:
- POS composes UI and delegates order creation to OrderContext.
- OrderContext centralizes API calls and state normalization.
- api.js abstracts HTTP requests, token handling, and error propagation.
- orders.js orchestrates business logic, notifications, and side effects.
- kitchen.js provides operational visibility and control.
- tables.js supplies table data and waiter zone configuration.
- deliveryPricingService.js computes fees and is reused by both frontend and backend.

**Diagram sources**
- [POS.jsx:1-862](file://biryanibox-frontend/src/components/POS.jsx#L1-L862)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

**Section sources**
- [POS.jsx:1-862](file://biryanibox-frontend/src/components/POS.jsx#L1-L862)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

## Performance Considerations
- Debounced delivery pricing reduces unnecessary API calls while typing addresses.
- Polling interval balances freshness with server load; adjust based on traffic.
- Batch fetching of items and deliveries minimizes N+1 queries in backend responses.
- Fallback pricing ensures checkout proceeds even without Google Maps credentials.

Recommendations:
- Consider WebSockets for real-time updates instead of polling.
- Cache menu and table data on the client with invalidation strategies.
- Optimize image loading and use lazy loading for menu images.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Network errors: The API layer throws a descriptive error when fetch fails; verify server is running and BASE URL is correct.
- Unauthorized access: 401 clears tokens and dispatches an event; re-authenticate and retry.
- Stale menu items: Backend returns a code indicating stale items; remove lines from cart and retry.
- Pricing failures: Display geoError and allow manual retry; ensure GOOGLE_MAPS_API_KEY is configured for exact routing.
- Table not found: Backend swallows P2025 for missing tables; ensure table exists or rescan QR.

Operational checks:
- Verify waiter zone assignments and table statuses.
- Confirm chef and manager notifications are being sent.
- Ensure ingredient stock deductions succeed; check for foreign key constraints.

**Section sources**
- [api.js:18-68](file://biryanibox-frontend/src/services/api.js#L18-L68)
- [orders.js:30-35](file://biryanibox-backend/routes/orders.js#L30-L35)
- [orders.js:562-591](file://biryanibox-backend/routes/orders.js#L562-L591)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)

## Conclusion
The POS component integrates menu browsing, cart management, table selection, delivery pricing, and order submission into a cohesive in-store workflow. It relies on robust backend validation, inventory deduction, role-based notifications, and kitchen routing. Real-time updates are achieved through polling and normalized state. Extension points exist for adding order types, customizing layout, integrating payment gateways, and connecting to external inventory and routing systems.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Key API Endpoints Used by POS
- Orders: create, update status, set estimate, confirm, rate, delete, financials, history, waiter/chef lists, track.
- Tables: get available, assign waiter, bulk assign, update status.
- Delivery pricing: calculate, config, update config.

**Section sources**
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [api.js:184-197](file://biryanibox-frontend/src/services/api.js#L184-L197)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)