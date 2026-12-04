# Component Library

<cite>
**Referenced Files in This Document**
- [Navbar.jsx](file://biryanibox-frontend/src/components/Navbar.jsx)
- [Footer.jsx](file://biryanibox-frontend/src/components/Footer.jsx)
- [POS.jsx](file://biryanibox-frontend/src/components/POS.jsx)
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context\OrderContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [tailwind.config.js](file://biryanibox-frontend/tailwind.config.js)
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
This document explains the reusable UI components that power the Biryani Box frontend. It focuses on how to use each component, what props and events it supports, how state flows through the global context system, and how styling and responsive behavior are implemented with Tailwind CSS. The documented components are:

- Navbar: navigation bar with authentication-aware actions, mobile menu, and table-session awareness.
- Footer: site information block with contact details, hours, and branding.
- POS: point-of-sale interface for dine-in, pickup, and delivery orders with cart management, payment selection, and order confirmation.
- TableQR: QR code generator and preview for table ordering, including download, print, and copy link.
- ProtectedRoute: route guard that enforces authentication and role-based access.

The goal is to help developers integrate these components consistently while respecting shared state, event handling, and design tokens.

## Project Structure
The components live under `biryanibox-frontend/src/components`. Global state is provided by React contexts under `src/context`, and styling uses Tailwind CSS configured in `tailwind.config.js`.

```mermaid
graph TB
subgraph "Components"
NAV["Navbar.jsx"]
FTR["Footer.jsx"]
POS["POS.jsx"]
TQR["TableQR.jsx"]
PR["ProtectedRoute.jsx"]
end
subgraph "Contexts"
AUTH["AuthContext.jsx"]
ORD["OrderContext.jsx"]
CART["CartContext.jsx"]
HOOKS["useContextHooks.js"]
end
subgraph "Styling"
TW["tailwind.config.js"]
end
NAV --> HOOKS
POS --> HOOKS
PR --> HOOKS
HOOKS --> AUTH
HOOKS --> ORD
HOOKS --> CART
NAV -.-> TW
POS -.-> TW
TQR -.-> TW
FTR -.-> TW
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-800](file://biryanibox-frontend/src/components/POS.jsx#L1-L800)
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-800](file://biryanibox-frontend/src/components/POS.jsx#L1-L800)
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

## Core Components
This section summarizes each component’s purpose, props, events, and integration points.

- Navbar
  - Purpose: Top navigation with logo, links, cart badge, profile dropdown, sign-in/sign-out, and mobile menu.
  - Props: None required; reads auth and cart from context.
  - Events: Internal navigation via React Router; dispatches custom window events for order mode changes.
  - Integration: Uses `useAuth` and `useCart`; navigates to `/cart`, `/auth`, `/profile`, `/dashboard`.

- Footer
  - Purpose: Static footer with brand, location, phone, website, hours, and security note.
  - Props: None.
  - Events: None.
  - Styling: Fully Tailwind-based layout and typography.

- POS
  - Purpose: Point-of-sale screen for adding items to a local cart, selecting order type (dine-in, pickup, delivery), choosing payment method, validating inputs, and placing orders.
  - Props: `user`, `onBack`.
  - Events: Triggers order creation via `createOrder` from `useOrders`; shows success and customer notification toast.
  - Integration: Reads menu from `useOrders`; uses `tablesAPI` and `deliveryPricingAPI`; updates local cart and order state.

- TableQR
  - Purpose: Generate, preview, download, print, and copy QR codes for table menus.
  - Props: `table` object; exposes `TableQRThumb` and `TableQRModal`.
  - Events: Open/close modal; copy link; download PNG; print.
  - Output: URL built from `VITE_PUBLIC_URL` or current origin with `?table=` query.

- ProtectedRoute
  - Purpose: Guard routes based on authentication and roles.
  - Props: `children`, `allowedRoles`.
  - Behavior: Waits for `authReady`, redirects unauthenticated users to `/auth`, handles rider/delivery routing, and enforces allowed roles.

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Footer.jsx:1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [POS.jsx:1-800](file://biryanibox-frontend/src/components/POS.jsx#L1-L800)
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Architecture Overview
The components rely on three primary contexts:

- AuthContext: Manages user session, login/logout, and `authReady` flag.
- OrderContext: Provides menu, orders, coupons, and order lifecycle methods like `createOrder`.
- CartContext: Manages per-table carts, syncs with backend when logged in as customer, and exposes total and table number.

```mermaid
classDiagram
class Navbar {
+state isScrolled
+state isMobileMenuOpen
+state isProfileOpen
+state orderMode
+handleNavClick(href)
+handleLogout()
}
class POS {
+props user
+props onBack
+state cart
+state orderMode
+state selectedTable
+state paymentMethod
+handlePlaceOrder()
+confirmPlaceOrder()
}
class TableQR {
+props table
+export TableQRThumb(table, onOpen)
+export TableQRModal(table, onClose)
+tableMenuUrl(table)
+tableDisplayName(table)
}
class ProtectedRoute {
+props children
+props allowedRoles
+render()
}
class AuthContext {
+state user
+state authReady
+login(emailOrRole, password)
+logout()
}
class OrderContext {
+state menu
+state orders
+createOrder(cart, table, waiter, customerName, deliveryParams)
}
class CartContext {
+state cart
+state tableNumber
+addToCart(item)
+removeFromCart(itemId)
+clearCart()
}
Navbar --> AuthContext : "uses"
Navbar --> CartContext : "uses"
POS --> OrderContext : "uses"
POS --> CartContext : "reads tableNumber"
ProtectedRoute --> AuthContext : "uses"
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-800](file://biryanibox-frontend/src/components/POS.jsx#L1-L800)
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

## Detailed Component Analysis

### Navbar
Navbar provides top-level navigation, profile actions, and mobile menu. It adapts to whether a customer is scanning a table QR by computing a special home link that preserves the `?table=` parameter.

Key behaviors:
- Scroll detection toggles background blur and shadow.
- Desktop nav includes links and right-side actions (open status, cart badge, profile dropdown).
- Profile dropdown shows Profile Hub, Dashboard (for non-customer roles), and Sign Out.
- Mobile menu includes order mode toggle and navigation links.
- Custom events update order mode across the app.

Props:
- None required.

Events:
- `handleNavClick(href)` navigates and scrolls appropriately.
- `handleLogout()` calls `logout()` from `useAuth` and navigates to home.

Usage patterns:
- Wrap application content with providers so `useAuth` and `useCart` work.
- Use `getOrderType` / `setOrderTypeLS` aliases for backward compatibility.

Responsive considerations:
- Hidden desktop links on small screens; hamburger opens mobile menu.
- Backdrop blur and compact spacing for mobile.

Tailwind styling:
- Uses theme colors (`primary`, `bg-main`, `text-muted`) and utility classes for layout, transitions, and shadows.

```mermaid
sequenceDiagram
participant User as "User"
participant Nav as "Navbar"
participant Router as "React Router"
participant Auth as "AuthContext"
participant Cart as "CartContext"
User->>Nav : Click "Sign In"
Nav->>Router : navigate("/auth")
User->>Nav : Click profile avatar
Nav->>Nav : Toggle profile dropdown
User->>Nav : Click "Dashboard"
Nav->>Router : navigate("/dashboard")
User->>Nav : Click "Sign Out"
Nav->>Auth : logout()
Nav->>Router : navigate("/")
```

**Diagram sources**
- [Navbar.jsx:113-219](file://biryanibox-frontend/src/components/Navbar.jsx#L113-L219)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:122-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L129)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)

### Footer
Footer displays static site information using Tailwind grid and icons. It does not require props or events.

Props:
- None.

Events:
- None.

Usage patterns:
- Place at the bottom of page layouts.
- Update text and links directly in the component if needed.

Responsive considerations:
- Single column on small screens; multi-column grid on medium and large screens.

Tailwind styling:
- Uses theme colors and spacing utilities; decorative gradient blur behind content.

**Section sources**
- [Footer.jsx:1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)

### POS
POS is the central point-of-sale interface. It manages local cart state, order type selection, table selection, delivery form, payment method selection, validation, and order confirmation.

Props:
- `user`: Current authenticated user object.
- `onBack`: Optional callback to navigate back.

State:
- Local cart array.
- Order mode: `dinein`, `pickup`, `delivery`.
- Selected table for dine-in.
- Delivery fields: name, email, address, phone, notes, error.
- Payment method: `cash`, `card`, `upi`.
- Delivery pricing data and loading/error states.

Key functions:
- `addToCart(item)`, `removeFromCart(itemId)`: Manage local cart quantities.
- `handlePlaceOrder()`: Validates cart, payment method, and delivery fields; opens confirmation modal.
- `confirmPlaceOrder()`: Calls `createOrder` from `useOrders` with appropriate parameters; resets state and shows success.
- `loadTables()`: Fetches available tables from API.
- `autoCalcDistance(address)`: Debounced call to delivery pricing API.

Integration:
- Menu comes from `useOrders`.
- Tables and delivery pricing come from services.
- Customer notification toast is driven by `customerNotification` from `useOrders`.

Responsive considerations:
- Grid layout switches from single column to multi-column on larger screens.
- Category tabs scroll horizontally on small screens.

Tailwind styling:
- Uses theme colors, backdrop blur, rounded corners, and animations for modals and toasts.

```mermaid
flowchart TD
Start(["POS Entry"]) --> SelectMode["Select Order Mode<br/>Dine-In | Pickup | Delivery"]
SelectMode --> DineIn{"Dine-In?"}
DineIn --> |Yes| PickTable["Pick Available Table"]
DineIn --> |No| DeliveryForm{"Delivery Form"}
DeliveryForm --> |Yes| FillFields["Fill Name, Email, Address, Phone"]
DeliveryForm --> |No| PickupExtras["Pickup Extras"]
FillFields --> CalcFee["Auto-Calculate Delivery Fee"]
CalcFee --> Validate["Validate Fields & Payment Method"]
PickTable --> Validate
PickupExtras --> Validate
Validate --> ConfirmModal["Show Confirmation Modal"]
ConfirmModal --> PlaceOrder["Call createOrder(cart, table, user.name, null, deliveryParams)"]
PlaceOrder --> Success["Reset State & Show Success Toast"]
Success --> End(["POS Exit"])
```

**Diagram sources**
- [POS.jsx:84-267](file://biryanibox-frontend/src/components/POS.jsx#L84-L267)
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)

**Section sources**
- [POS.jsx:1-800](file://biryanibox-frontend/src/components/POS.jsx#L1-L800)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

### TableQR
TableQR generates QR codes for table menus and provides utilities for previewing, downloading, printing, and copying links.

Props:
- `table`: Object containing `label` or `table_number`, optionally `capacity` and `type`.

Exports:
- `TableQRThumb({ table, onOpen })`: Small clickable thumbnail showing a generated QR preview.
- `TableQRModal({ table, onClose })`: Full-screen modal with QR image, link preview, download PNG, print, and copy link.
- `tableMenuUrl(table)`: Builds the storefront URL with `?table=` query.
- `tableDisplayName(table)`: Human-friendly display name for the table.

Behavior:
- Generates QR data URLs asynchronously.
- Handles errors gracefully and shows loader while generating.
- Copies link to clipboard and prints a clean layout.

Responsive considerations:
- Modal scales to viewport height and centers content.

Tailwind styling:
- Dark theme with subtle borders and hover effects.

```mermaid
sequenceDiagram
participant Admin as "Admin"
participant Thumb as "TableQRThumb"
participant Modal as "TableQRModal"
participant QR as "qrcode lib"
participant Store as "Storefront"
Admin->>Thumb : Click thumbnail
Thumb->>Modal : onOpen()
Modal->>QR : toDataURL(url, options)
QR-->>Modal : dataUrl
Admin->>Modal : Download PNG
Modal->>Store : Open ?table= link
Admin->>Modal : Copy Link
Modal->>Store : Clipboard writeText(url)
```

**Diagram sources**
- [TableQR.jsx:29-211](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L211)

**Section sources**
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)

### ProtectedRoute
ProtectedRoute guards routes based on authentication and roles.

Props:
- `children`: Content to render when access is granted.
- `allowedRoles`: Array of roles permitted to view the route.

Behavior:
- Shows a spinner while `authReady` is false.
- Redirects unauthenticated users to `/auth`.
- Routes riders/delivery users away from staff-only pages.
- Enforces `allowedRoles`; otherwise redirects to home or `/auth`.

Usage patterns:
- Wrap protected pages with `<ProtectedRoute allowedRoles={['staff', 'admin']} />`.

Tailwind styling:
- Minimal spinner and muted text for loading state.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Dependency Analysis
Components depend on contexts and services:

- Navbar depends on `useAuth` and `useCart` for user state and cart badge.
- POS depends on `useOrders` for menu and order creation, plus services for tables and delivery pricing.
- TableQR depends on `qrcode` library and environment variables for storefront URL.
- ProtectedRoute depends on `useAuth` for session and role checks.

```mermaid
graph LR
NAV["Navbar.jsx"] --> HOOKS["useContextHooks.js"]
POS["POS.jsx"] --> HOOKS
PR["ProtectedRoute.jsx"] --> HOOKS
HOOKS --> AUTH["AuthContext.jsx"]
HOOKS --> ORD["OrderContext.jsx"]
HOOKS --> CART["CartContext.jsx"]
POS --> SVC["services/api.js"]
TQR["TableQR.jsx"] --> ENV["import.meta.env.VITE_PUBLIC_URL"]
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-800](file://biryanibox-frontend/src/components/POS.jsx#L1-L800)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

## Performance Considerations
- Debounce delivery fee calculation to avoid excessive API calls while typing an address.
- Use memoization for derived values such as category lists.
- Keep local cart operations fast; only sync with backend when necessary (logged-in customer, not in table session).
- Avoid re-rendering heavy sections by splitting into smaller components and using conditional rendering.
- Prefer Tailwind utility classes over custom CSS for faster build-time optimization.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:

- Navbar profile dropdown not closing: Ensure click handlers toggle `isProfileOpen` and close on navigation or logout.
- POS order placement fails: Verify payment method is selected and delivery fields are valid; check `deliveryError` messages.
- Delivery fee not calculating: Ensure address length meets minimum threshold and backend pricing service is reachable; inspect `geoLoading` and `geoError`.
- Table QR not pointing to correct storefront: Set `VITE_PUBLIC_URL` in deployment environment; verify `tableMenuUrl` output.
- ProtectedRoute redirect loop: Confirm `authReady` becomes true after initial `/me` verification; ensure `allowedRoles` matches user role.

**Section sources**
- [POS.jsx:204-267](file://biryanibox-frontend/src/components/POS.jsx#L204-L267)
- [TableQR.jsx:9-18](file://biryanibox-frontend/src/components/TableQR.jsx#L9-L18)
- [ProtectedRoute.jsx:8-33](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L8-L33)

## Conclusion
These components provide a cohesive, accessible, and responsive foundation for the Biryani Box frontend. They integrate cleanly with global contexts for authentication, orders, and cart state, and they leverage Tailwind CSS for consistent styling. By following the usage patterns and troubleshooting tips outlined here, teams can extend and compose these components effectively across the application.

[No sources needed since this section summarizes without analyzing specific files]