# Frontend Documentation

<cite>
**Referenced Files in This Document**
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [Navbar.jsx](file://biryanibox-frontend/src/components/Navbar.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Login.jsx](file://biryanibox-frontend/src/pages/Login.jsx)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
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
10. [Appendices](#appendices)

## Introduction
This document provides comprehensive frontend documentation for the Biryani Box React application. It explains the Vite build configuration, React Router setup, Tailwind CSS styling, Context API state management with custom hooks, component hierarchy, reusable UI components, page organization, and the API service layer for HTTP communication and error handling. It also documents routing guards for protected routes, authentication flows, user session management, and guidelines for adding new pages, components, and features while maintaining consistency.

## Project Structure
The frontend is a Vite + React application using React Router v6, Tailwind CSS, and Context-based global state. The entry point mounts providers around the app and renders the router tree.

Key structural elements:
- Application bootstrap and provider composition are defined at the root.
- Routing is centralized in the main App component.
- Global state lives in Context providers (auth, orders/menu, cart).
- API calls are centralized in a single service module.
- Styling uses Tailwind with a custom theme.

```mermaid
graph TB
A["main.jsx<br/>Provider bootstrap"] --> B["App.jsx<br/>Router & Routes"]
B --> C["components/ProtectedRoute.jsx"]
B --> D["pages/*<br/>Home, Login, CustomerAuth, Cart, Checkout, etc."]
D --> E["components/Navbar.jsx"]
D --> F["services/api.js"]
A --> G["context/AuthContext.jsx"]
A --> H["context/OrderContext.jsx"]
A --> I["context/CartContext.jsx"]
G --> F
H --> F
I --> F
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Core Components
- Providers and Hooks
  - AuthContext: manages login/logout, token persistence, role-aware redirects, and normalized user state.
  - OrderContext: loads menu, ingredients, and orders; exposes order creation, status updates, and coupon logic.
  - CartContext: maintains per-table or account-scoped carts, syncs to backend when authenticated, and computes totals.
  - useContextHooks: exports useAuth, useOrders, useCart, useDemoData for consuming contexts.

- Routing and Guards
  - App.jsx defines public, rider, and staff routes with ProtectedRoute enforcing roles.
  - LoginGuard prevents already-authenticated users from visiting /customerAuth and redirects appropriately.

- Reusable UI
  - Navbar handles navigation, profile dropdown, cart badge, and order mode toggles.
  - Home contains hero, menu categories, filters, announcements, and feedback sections.

- API Service Layer
  - api.js centralizes fetch requests, headers, 401 handling, normalization helpers, and domain-specific modules (auth, menu, orders, cart, checkout, etc.).

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Architecture Overview
The application follows a layered architecture:
- Presentation layer: Pages and shared components render UI.
- State layer: Context providers manage global state and side effects.
- Data layer: api.js encapsulates HTTP calls, error handling, and data normalization.
- Security layer: ProtectedRoute enforces role-based access; AuthContext persists tokens and normalizes user data.

```mermaid
graph TB
subgraph "Presentation"
P1["App.jsx"]
P2["Navbar.jsx"]
P3["Home.jsx"]
P4["Login.jsx"]
P5["CustomerAuth.jsx"]
end
subgraph "State"
S1["AuthContext.jsx"]
S2["OrderContext.jsx"]
S3["CartContext.jsx"]
S4["useContextHooks.js"]
end
subgraph "Security"
G1["ProtectedRoute.jsx"]
end
subgraph "Data"
D1["api.js"]
end
P1 --> G1
P1 --> P2
P1 --> P3
P1 --> P4
P1 --> P5
P2 --> S4
P3 --> S4
P4 --> S4
P5 --> S4
S1 --> D1
S2 --> D1
S3 --> D1
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Detailed Component Analysis

### Authentication Flow and Session Management
The authentication flow supports both customer and staff logins, OTP-based registration, and password reset via OTP.

```mermaid
sequenceDiagram
participant U as "User"
participant L as "Login.jsx"
participant CA as "AuthContext.jsx"
participant API as "api.js"
participant R as "App.jsx"
U->>L : Enter email/password
L->>CA : login(email, password)
CA->>API : POST /auth/login
API-->>CA : {user, token}
CA-->>L : result {success, user, token}
L->>CA : commitLogin(user, token)
CA->>API : GET /auth/me (on mount)
API-->>CA : normalized user
CA-->>R : authReady = true
R->>R : Redirect by role (/dashboard, /rider, /profile)
```

**Diagram sources**
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### Routing and Protected Routes
Routes are organized into public, rider, and staff sections. ProtectedRoute ensures only allowed roles can access specific routes and waits for authReady before redirecting.

```mermaid
flowchart TD
Start(["Route Rendered"]) --> CheckReady{"authReady?"}
CheckReady --> |No| Loading["Show verifying session…"]
CheckReady --> |Yes| HasUser{"Has user?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| RoleCheck{"Role allowed?"}
RoleCheck --> |No| Redirect["Redirect based on role"]
RoleCheck --> |Yes| Render["Render children"]
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Menu, Orders, and Cart State
Menu and orders are managed in OrderContext; cart state is isolated in CartContext. The Home page integrates filtering, category tabs, and add-to-cart interactions.

```mermaid
classDiagram
class OrderContext {
+menu
+orders
+ingredients
+createOrder()
+updateOrderStatus()
+toggleMenuAvailability()
}
class CartContext {
+cart
+total
+addToCart()
+removeFromCart()
+clearCart()
}
class Home {
+filters
+categoryTabs
+addToCart()
}
OrderContext --> Home : "provides menu/orders"
CartContext --> Home : "provides cart actions"
```

**Diagram sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

**Section sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

### Navigation and Mode Toggles
Navbar provides navigation links, profile dropdown, cart badge, and order mode toggles (dine-in/delivery). It respects table sessions and dispatches events to keep other components in sync.

```mermaid
sequenceDiagram
participant N as "Navbar.jsx"
participant LS as "localStorage"
participant W as "window events"
participant H as "Home.jsx"
N->>LS : setOrderMode(mode)
N->>W : dispatch bb_order_mode_change
H->>W : listen bb_menu_reset
N->>H : navigate + scrollIntoView
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

## Dependency Analysis
The frontend has clear separation between presentation, state, and data layers. Dependencies flow from pages and components to context hooks, which in turn call the API service.

```mermaid
graph LR
App["App.jsx"] --> PR["ProtectedRoute.jsx"]
App --> Pages["Pages"]
Pages --> Hooks["useContextHooks.js"]
Hooks --> ACtx["AuthContext.jsx"]
Hooks --> OCtx["OrderContext.jsx"]
Hooks --> CCtx["CartContext.jsx"]
ACtx --> API["api.js"]
OCtx --> API
CCtx --> API
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Performance Considerations
- Code splitting: Vite manualChunks separates vendor libraries (React, framer-motion, lucide-react) and heavy pages (Dashboard, POS, Home, Auth) into dedicated chunks to improve initial load time.
- Chunk size warning limit is configured to avoid oversized bundles.
- Polling: OrderContext polls orders every 10 seconds for dashboard synchronization; ensure this is appropriate for your scale.
- Image optimization: Use optimized images and consider lazy loading for large assets.
- Avoid unnecessary re-renders: Memoize expensive computations in components and leverage React.memo where appropriate.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Unauthorized: api.js clears stale tokens and dispatches a global event; AuthContext listens and resets user state. Ensure logout clears localStorage keys.
- Network errors: api.js wraps fetch errors with a descriptive message; verify server URL and connectivity.
- Cart sync failures: CartContext falls back to local storage if DB load fails; check permissions and token validity.
- Menu fallback: OrderContext uses mock menu when backend is unavailable; confirm backend availability for live data.

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

## Conclusion
The Biryani Box frontend is structured around a clean separation of concerns: routing and guards in App.jsx, global state in Context providers, and a centralized API service. Tailwind CSS provides consistent theming, and Vite config optimizes bundle sizes. Following the patterns documented here will help maintain consistency when adding new pages, components, and features.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Build and Styling Configuration
- Vite config defines plugins, manualChunks for code splitting, and chunk size warnings.
- Tailwind config extends colors, fonts, shadows, and background gradients.

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

### Guidelines for Adding New Pages, Components, and Features
- Add a new page:
  - Create a new file under src/pages with a default export component.
  - Register a route in App.jsx within the appropriate section (public, rider, or staff).
  - Wrap staff-only routes with ProtectedRoute and specify allowedRoles.
- Add a reusable component:
  - Place it under src/components and export a default functional component.
  - Consume global state via useContextHooks (useAuth, useOrders, useCart).
  - Style with Tailwind classes following existing patterns.
- Integrate with the API:
  - Add methods to the relevant module in api.js (e.g., ordersAPI, menuAPI).
  - Call these methods from context or components and handle errors consistently.
- Maintain consistency:
  - Follow naming conventions and folder structure.
  - Use existing hooks and contexts instead of duplicating logic.
  - Keep styling aligned with the Tailwind theme.

[No sources needed since this section provides general guidance]