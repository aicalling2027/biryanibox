# Routing and Navigation

<cite>
**Referenced Files in This Document**
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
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
This document explains the routing and navigation system used by the BiryaniBox frontend. It covers React Router v6 configuration, route definitions, nested routing patterns, role-based access control using a protected route wrapper, login guard behavior, public/staff/rider navigation flows, URL parameter handling, query string usage, programmatic navigation techniques, and performance considerations such as lazy loading strategies for large components.

## Project Structure
The routing layer is centralized in the application root component. Public customer routes, staff dashboard routes, rider portal routes, and authentication guards are declared together. Protected routes wrap sensitive pages with role checks. Context provides authentication state consumed by guards and pages.

```mermaid
graph TB
App["App.jsx<br/>Router + Routes"] --> Public["Public Routes<br/>Home / Cart / Checkout / Auth / History / Gift Cards / Catering / Reservations / Contact / Profile"]
App --> LoginGuard["LoginGuard<br/>Redirects authenticated users"]
App --> StaffRoutes["Staff Routes<br/>/dashboard + /dashboard/*"]
App --> RiderRoutes["Rider Routes<br/>/rider + /delivery/hub redirect"]
StaffRoutes --> Dashboard["Dashboard.jsx"]
RiderRoutes --> DeliveryDashboard["DeliveryDashboard.jsx"]
LoginGuard --> CustomerAuth["CustomerAuth.jsx"]
Public --> Home["Home.jsx"]
Public --> Cart["Cart.jsx"]
Public --> Checkout["Checkout.jsx"]
```

**Diagram sources**
- [App.jsx:38-88](file://biryanibox-frontend/src/App.jsx#L38-L88)
- [Dashboard.jsx:1-20](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L20)
- [DeliveryDashboard.jsx:1-12](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L12)
- [Home.jsx:1-15](file://biryanibox-frontend/src/pages/Home.jsx#L1-L15)
- [Cart.jsx:1-15](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L15)
- [Checkout.jsx:1-12](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L12)

**Section sources**
- [App.jsx:38-88](file://biryanibox-frontend/src/App.jsx#L38-L88)

## Core Components
- BrowserRouter (Router): Wraps the app and enables client-side routing with history-based URLs.
- Routes and Route: Declares all top-level paths and their elements.
- Navigate: Used for redirects from guards and within pages.
- ProtectedRoute: Guards routes based on authentication and allowed roles.
- LoginGuard: Redirects already-authenticated users away from login to appropriate dashboards.
- AuthContext: Provides user, authReady, and authentication actions consumed by guards and pages.

Key responsibilities:
- Centralized route declarations in the root component.
- Role-based protection via ProtectedRoute.
- Optimistic login form rendering while verifying token via authReady.
- Programmatic navigation using useNavigate and search params via useSearchParams.

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Architecture Overview
The routing architecture uses React Router v6 with a single Router at the root. Public routes render without authentication. Sensitive routes are wrapped with ProtectedRoute, which waits for authReady before deciding whether to show content or redirect. The LoginGuard prevents authenticated users from accessing the login page by redirecting them to the correct destination based on role.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant Router as "BrowserRouter"
participant App as "App.jsx"
participant Guard as "ProtectedRoute.jsx"
participant Auth as "AuthContext.jsx"
participant Page as "Page Component"
Browser->>Router : Navigate to /dashboard
Router->>App : Render Routes
App->>Guard : Wrap /dashboard with ProtectedRoute
Guard->>Auth : Read { user, authReady }
Auth-->>Guard : { user?, authReady? }
alt authReady false
Guard-->>Browser : Show loading spinner
else user missing
Guard-->>Browser : Navigate to /auth
else role not allowed
Guard-->>Browser : Navigate to / or /auth
else role allowed
Guard-->>Page : Render Dashboard
end
```

**Diagram sources**
- [App.jsx:38-88](file://biryanibox-frontend/src/App.jsx#L38-L88)
- [ProtectedRoute.jsx:5-36](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L36)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

## Detailed Component Analysis

### Root Router and Route Definitions
- Router configuration: Uses BrowserRouter with future flags for transition and relative splat path behavior.
- Public routes: Home, Cart, Checkout, CustomerAuth, OrderHistory, GiftCards, Catering, Reservations, Contact, Profile.
- Login guard: Wraps CustomerAuth to prevent authenticated users from seeing login.
- Rider portal: Protected route for delivery/rider roles; alias /delivery/hub redirects to /rider.
- Staff dashboard: Protected route for owner/manager/waiter/chef roles; nested wildcard /dashboard/* renders the same Dashboard component.
- Fallback: Unknown paths redirect to home.

```mermaid
flowchart TD
Start(["App Entry"]) --> Router["BrowserRouter"]
Router --> Public["Public Routes"]
Router --> LoginGuard["LoginGuard -> CustomerAuth"]
Router --> Rider["ProtectedRoute allowedRoles=['delivery','rider'] -> DeliveryDashboard"]
Router --> Staff["ProtectedRoute allowedRoles=['owner','manager','waiter','chef'] -> Dashboard"]
Staff --> Nested["Wildcard /dashboard/* -> Dashboard"]
Router --> Fallback["* -> Navigate('/')"]
```

**Diagram sources**
- [App.jsx:38-88](file://biryanibox-frontend/src/App.jsx#L38-L88)

**Section sources**
- [App.jsx:38-88](file://biryanibox-frontend/src/App.jsx#L38-L88)

### ProtectedRoute Component
ProtectedRoute enforces:
- Wait for authReady to avoid flash redirects.
- Redirect unauthenticated users to /auth.
- Redirect riders attempting to access staff routes to /rider.
- Redirect unauthorized roles to / for customers or /auth otherwise.

```mermaid
flowchart TD
Enter(["ProtectedRoute Entry"]) --> CheckReady{"authReady?"}
CheckReady --> |No| Loading["Show loading spinner"]
CheckReady --> |Yes| CheckUser{"user present?"}
CheckUser --> |No| ToAuth["Navigate('/auth')"]
CheckUser --> |Yes| CheckRole{"role in allowedRoles?"}
CheckRole --> |No| Redirect["Navigate('/' if customer, else '/auth')"]
CheckRole --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:5-36](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L36)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### LoginGuard Wrapper
LoginGuard ensures:
- If authReady is false, render children optimistically.
- If user exists, redirect based on role:
  - delivery/rider → /rider
  - owner/manager/waiter/chef → /dashboard
  - customer → /profile
- Otherwise, render the login page.

```mermaid
flowchart TD
Enter(["LoginGuard Entry"]) --> Ready{"authReady?"}
Ready --> |No| Children["Render children"]
Ready --> |Yes| HasUser{"user present?"}
HasUser --> |No| Children
HasUser --> |Yes| RoleCheck{"user.role"}
RoleCheck --> |delivery|rider| Rider["Navigate('/rider')"]
RoleCheck --> |owner/manager/waiter/chef| Staff["Navigate('/dashboard')"]
RoleCheck --> |customer| Profile["Navigate('/profile')"]
```

**Diagram sources**
- [App.jsx:18-36](file://biryanibox-frontend/src/App.jsx#L18-L36)

**Section sources**
- [App.jsx:18-36](file://biryanibox-frontend/src/App.jsx#L18-L36)

### Authentication Context and Auth Flow
AuthContext manages:
- Initial token verification via API when a token exists.
- Setting authReady after verification completes or fails.
- Handling global 401 events to clear user state.
- Normalizing user data and persisting tokens/user info.

```mermaid
sequenceDiagram
participant App as "App.jsx"
participant Auth as "AuthContext.jsx"
participant API as "authAPI.me()"
participant Storage as "localStorage"
App->>Auth : Mount Provider
Auth->>Storage : Read 'bb_token'
alt Token exists
Auth->>API : Call me()
API-->>Auth : User data
Auth->>Storage : Save 'bb_user'
else No token
Auth->>Auth : Set authReady = true
end
API-->>Auth : Finally set authReady = true
```

**Diagram sources**
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Public Routes: Home, Cart, Checkout
- Home:
  - Reads table number from query string (?table=...) to switch to a table menu view.
  - Uses useNavigate for programmatic navigation to cart and sections.
  - Integrates with cart context and order hooks.
- Cart:
  - Uses useNavigate to go back to menu preserving table query.
  - Handles guest checkout flow and order placement.
  - Displays live order tracking and success banner.
- Checkout:
  - Uses useNavigate to return to cart and home.
  - Applies dynamic delivery pricing and reward coupons.
  - Processes payment and shows confirmation.

```mermaid
sequenceDiagram
participant Home as "Home.jsx"
participant Cart as "Cart.jsx"
participant Checkout as "Checkout.jsx"
participant Router as "useNavigate"
Home->>Router : navigate('/cart')
Cart->>Router : navigate('/checkout')
Checkout->>Router : navigate('/')
Note over Home,Cart : Query ?table preserved for dine-in sessions
```

**Diagram sources**
- [Home.jsx:141-264](file://biryanibox-frontend/src/pages/Home.jsx#L141-L264)
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)

**Section sources**
- [Home.jsx:1-296](file://biryanibox-frontend/src/pages/Home.jsx#L1-L296)
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)

### Staff Routes: Dashboard
- Protected by allowedRoles ['owner', 'manager', 'waiter', 'chef'].
- Nested wildcard /dashboard/* renders the same Dashboard component, enabling internal tabs and sub-routes managed by the component itself.
- Uses useNavigate and useSearchParams for internal navigation and tab state synchronization.

```mermaid
flowchart TD
StaffEntry["/dashboard"] --> Guard["ProtectedRoute allowedRoles=['owner','manager','waiter','chef']"]
Guard --> Dashboard["Dashboard.jsx"]
Dashboard --> Tabs["Internal Tabs & Subroutes"]
Dashboard --> SearchParams["useSearchParams for activeTab"]
```

**Diagram sources**
- [App.jsx:68-84](file://biryanibox-frontend/src/App.jsx#L68-L84)
- [Dashboard.jsx:1-20](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L20)

**Section sources**
- [App.jsx:68-84](file://biryanibox-frontend/src/App.jsx#L68-L84)
- [Dashboard.jsx:1-800](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L800)

### Rider Routes: DeliveryDashboard
- Protected by allowedRoles ['delivery', 'rider'].
- Alias /delivery/hub redirects to /rider.
- Uses useSearchParams to sync tab state with URL query parameters.
- Implements auto-refresh and visibility refresh for real-time updates.

```mermaid
flowchart TD
RiderEntry["/rider"] --> Guard["ProtectedRoute allowedRoles=['delivery','rider']"]
Guard --> Delivery["DeliveryDashboard.jsx"]
Delivery --> Params["useSearchParams('tab')"]
Delivery --> Refresh["Auto-refresh + VisibilityRefresh"]
Alias["/delivery/hub"] --> Redirect["Navigate('/rider')"]
```

**Diagram sources**
- [App.jsx:57-66](file://biryanibox-frontend/src/App.jsx#L57-L66)
- [DeliveryDashboard.jsx:567-631](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L631)

**Section sources**
- [App.jsx:57-66](file://biryanibox-frontend/src/App.jsx#L57-L66)
- [DeliveryDashboard.jsx:1-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L800)

### URL Parameter Handling and Query Strings
- Table scanning: Home reads ?table=... to enter table menu mode and preserves it when navigating back to menu.
- Tab state: DeliveryDashboard syncs tab selection with URL query parameters using setSearchParams and useSearchParams.
- Programmatic navigation: All pages use useNavigate for transitions, including passing query strings where needed.

```mermaid
flowchart TD
Scan["Scan QR -> /?table=N"] --> Home["Home.jsx reads searchParams.get('table')"]
Home --> TableMode["TableMenuView(tableParam)"]
TableMode --> Cart["navigate('/cart')"]
Cart --> MenuBack["navigate('/?table=N')"]
Rider["DeliveryDashboard.jsx"] --> TabURL["setSearchParams({ tab })"]
Rider --> TabRead["useSearchParams('tab')"]
```

**Diagram sources**
- [Home.jsx:141-264](file://biryanibox-frontend/src/pages/Home.jsx#L141-L264)
- [DeliveryDashboard.jsx:567-579](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L579)

**Section sources**
- [Home.jsx:1-296](file://biryanibox-frontend/src/pages/Home.jsx#L1-L296)
- [DeliveryDashboard.jsx:1-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L800)

### Programmatic Navigation Techniques
- useNavigate: Used across Home, Cart, Checkout, Dashboard, and DeliveryDashboard for transitions.
- Navigate component: Used in App.jsx for redirects from guards and fallback routes.
- Search params: useSearchParams for reading/writing query strings (e.g., table, tab).

Best practices observed:
- Preserve session context (e.g., table number) when navigating back to menu.
- Use replace flag for redirects that should not add history entries (guards).
- Debounce expensive operations (e.g., delivery pricing) to reduce network calls.

**Section sources**
- [App.jsx:18-36](file://biryanibox-frontend/src/App.jsx#L18-L36)
- [Home.jsx:141-264](file://biryanibox-frontend/src/pages/Home.jsx#L141-L264)
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)
- [DeliveryDashboard.jsx:567-579](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L579)

## Dependency Analysis
Routing dependencies:
- App.jsx depends on react-router-dom (Router, Routes, Route, Navigate) and imports all page components.
- ProtectedRoute depends on AuthContext for user and authReady.
- Pages depend on contexts (useAuth, useCart, useOrders) and services (api modules).
- AuthContext depends on api.js for authentication endpoints.

```mermaid
graph LR
App["App.jsx"] --> Pages["Pages (Home, Cart, Checkout, Dashboard, DeliveryDashboard)"]
App --> Guards["ProtectedRoute, LoginGuard"]
Guards --> Auth["AuthContext"]
Pages --> Auth
Pages --> Services["services/api"]
Auth --> Services
```

**Diagram sources**
- [App.jsx:1-17](file://biryanibox-frontend/src/App.jsx#L1-L17)
- [ProtectedRoute.jsx:1-4](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L4)
- [AuthContext.jsx:1-4](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L4)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Performance Considerations
- Lazy loading: For large components like Dashboard and DeliveryDashboard, consider using React.lazy and Suspense to split bundles and reduce initial load time.
- Code splitting: Wrap heavy route elements with lazy loading to defer non-critical code until navigation occurs.
- Memoization: Use React.memo for stable components (e.g., Sidebar in Dashboard) to avoid unnecessary re-renders.
- Debouncing: Debounce expensive operations such as delivery fee calculation to limit API calls.
- Polling strategy: Use interval-based polling with visibility refresh to keep rider data fresh without excessive requests.
- Avoid redundant renders: Ensure guards wait for authReady to prevent flash redirects and unnecessary re-renders.

Recommendations:
- Implement lazy loading for protected routes to improve first paint performance.
- Keep ProtectedRoute minimal and fast; move heavy UI out of guards.
- Optimize search param updates to avoid unnecessary re-renders.
- Cache frequently accessed data locally when safe (e.g., table numbers, user preferences).

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Flash redirect to login: Ensure authReady is true before making redirect decisions in ProtectedRoute.
- Riders redirected to staff dashboard: Verify allowedRoles logic and role mapping in ProtectedRoute.
- Lost table session after ordering: Preserve ?table query when navigating back to menu from Cart.
- Stale cart items: Handle stale item IDs gracefully and prompt user to confirm before retrying.
- Delivery pricing errors: Debounce address changes and display error states clearly.

Debugging tips:
- Inspect URL query parameters for table and tab state.
- Check localStorage for tokens and user data consistency.
- Monitor API responses for 401 events and ensure user state is cleared.
- Use browser dev tools to track navigation and redirects.

**Section sources**
- [ProtectedRoute.jsx:5-36](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L36)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)
- [Cart.jsx:796-800](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L800)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)

## Conclusion
The routing and navigation system combines React Router v6 with role-based guards and context-driven authentication to deliver a secure and responsive experience across public, staff, and rider flows. ProtectedRoute and LoginGuard enforce access control while maintaining smooth user interactions. URL parameters and programmatic navigation enable flexible workflows such as table scanning and tab synchronization. Performance optimizations like lazy loading, debouncing, and memoization further enhance scalability and responsiveness.

[No sources needed since this section summarizes without analyzing specific files]