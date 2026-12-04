# Navbar Component

<cite>
**Referenced Files in This Document**
- [Navbar.jsx](file://biryanibox-frontend/src/components/Navbar.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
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
This document explains the Navbar component used in the Biryanibox frontend. It covers navigation behavior, responsive mobile menu, authentication integration, cart badge display, profile dropdown, order mode switching between dine-in and delivery, scroll-based styling changes, smooth scrolling, event handling, logout flow, and React Router integration. It also provides guidance on customizing links, handling different user roles, and extending the component with additional features.

## Project Structure
The Navbar is a self-contained React component that integrates with:
- React Router for navigation
- Auth context for user state and logout
- Cart context for cart items and table session awareness
- Local storage for persistent order mode and delivery type
- Framer Motion for animated transitions

```mermaid
graph TB
A["Navbar.jsx"] --> B["React Router<br/>useNavigate"]
A --> C["useAuth()<br/>from useContextHooks.js"]
A --> D["useCart()<br/>from useContextHooks.js"]
C --> E["AuthContext.jsx"]
D --> F["CartContext.jsx"]
A --> G["localStorage<br/>bb_order_mode / bb_delivery_type"]
A --> H["Framer Motion<br/>AnimatePresence + motion.div"]
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

## Core Components
- Navigation links: Home, Menu, Reservations, Gift Cards, Catering
- Order mode toggle: Dine-In vs Delivery (persisted to localStorage)
- Cart badge: shows item count from CartContext
- Profile dropdown: Profile Hub, Dashboard (role-dependent), Sign Out
- Mobile hamburger menu: collapsible navigation with same actions
- Scroll-aware header: adds blur/shadow when scrolled
- Smooth scrolling: handles special cases for Home and Menu anchors

Key responsibilities:
- Manage local UI state (scrolled, mobile menu open, profile dropdown open, order mode)
- Handle navigation clicks with route and scroll logic
- Integrate with auth and cart contexts
- Persist order mode and delivery type across sessions

**Section sources**
- [Navbar.jsx:27-118](file://biryanibox-frontend/src/components/Navbar.jsx#L27-L118)
- [Navbar.jsx:119-265](file://biryanibox-frontend/src/components/Navbar.jsx#L119-L265)

## Architecture Overview
The Navbar composes routing, user state, and cart state to provide a unified top navigation experience.

```mermaid
sequenceDiagram
participant U as "User"
participant N as "Navbar.jsx"
participant R as "React Router"
participant AC as "AuthContext.jsx"
participant CC as "CartContext.jsx"
participant LS as "localStorage"
U->>N : Clicks "Menu"
N->>R : navigate('/') or section anchor
N->>N : scrollIntoView({behavior : 'smooth'})
Note over N : Dispatches 'bb_menu_reset' if needed
U->>N : Clicks "Dine-In" or "Delivery"
N->>LS : setOrderModeLS(mode)
N->>N : update local orderMode state
N-->>U : Toggle highlights updated
U->>N : Clicks Profile avatar
N->>N : setIsProfileOpen(true/false)
U->>N : Clicks "Sign Out"
N->>AC : logout()
AC->>LS : remove tokens/user
N->>R : navigate('/')
```

**Diagram sources**
- [Navbar.jsx:54-117](file://biryanibox-frontend/src/components/Navbar.jsx#L54-L117)
- [Navbar.jsx:173-219](file://biryanibox-frontend/src/components/Navbar.jsx#L173-L219)
- [AuthContext.jsx:122-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L129)

## Detailed Component Analysis

### Navigation Links and Routing
- The component defines a static list of navigation links and renders them for both desktop and mobile views.
- Special handling exists for:
  - Home: navigates to root and scrolls to top; preserves table query param when inside a QR table session.
  - Menu: clears category parameters by navigating to home, then dispatches a reset event and scrolls to the menu section.
  - Other hash links: scrolls into view after ensuring the correct page is active.
- All other links use programmatic navigation via React Router.

```mermaid
flowchart TD
Start(["handleNavClick(href)"]) --> CheckHome{"href === '/'?"}
CheckHome --> |Yes| GoHome["navigate(homeHref)<br/>scrollTo(0, smooth)"]
CheckHome --> |No| CheckMenu{"href === '/#menu'?"}
CheckMenu --> |Yes| ResetMenu["navigate(homeHref)<br/>dispatch('bb_menu_reset')<br/>scrollIntoView('#menu')"]
CheckMenu --> |No| CheckHash{"href startsWith('/#')?"}
CheckHash --> |Yes| ScrollSection["scrollIntoView(sectionId)"]
CheckHash --> |No| Navigate["navigate(href)"]
GoHome --> CloseMobile["close mobile menu"]
ResetMenu --> CloseMobile
ScrollSection --> CloseMobile
Navigate --> CloseMobile
```

**Diagram sources**
- [Navbar.jsx:71-111](file://biryanibox-frontend/src/components/Navbar.jsx#L71-L111)

**Section sources**
- [Navbar.jsx:63-111](file://biryanibox-frontend/src/components/Navbar.jsx#L63-L111)

### Responsive Design and Mobile Hamburger Menu
- Desktop navigation is shown at medium screens and above; mobile uses a hamburger icon to toggle an overlay menu.
- The mobile menu includes:
  - Order mode toggle (Dine-In/Delivery)
  - Navigation links
  - Profile Hub and Sign Out for authenticated users, or Sign In for guests
- Animations are provided by Framer Motion for opening/closing the mobile menu and the profile dropdown.

```mermaid
classDiagram
class Navbar {
+state isScrolled
+state isMobileMenuOpen
+state isProfileOpen
+state orderMode
+handleNavClick(href)
+handleModeChange(mode)
+handleLogout()
}
class MobileMenu {
+toggle()
+renderLinks()
+renderAuthActions()
}
class ProfileDropdown {
+toggle()
+renderProfileHub()
+renderDashboardLink()
+renderSignOut()
}
Navbar --> MobileMenu : "renders when open"
Navbar --> ProfileDropdown : "renders when open"
```

**Diagram sources**
- [Navbar.jsx:223-263](file://biryanibox-frontend/src/components/Navbar.jsx#L223-L263)
- [Navbar.jsx:173-219](file://biryanibox-frontend/src/components/Navbar.jsx#L173-L219)

**Section sources**
- [Navbar.jsx:129-154](file://biryanibox-frontend/src/components/Navbar.jsx#L129-L154)
- [Navbar.jsx:223-263](file://biryanibox-frontend/src/components/Navbar.jsx#L223-L263)

### User Authentication Integration
- The component consumes user state and logout from the auth context.
- When not authenticated, it shows a Sign In button that navigates to the auth page.
- When authenticated, it shows a profile avatar with a dropdown containing:
  - Profile Hub
  - Dashboard link (only for non-customer roles)
  - Sign Out

```mermaid
sequenceDiagram
participant N as "Navbar.jsx"
participant AC as "AuthContext.jsx"
participant R as "React Router"
N->>AC : useAuth() -> { user, logout }
alt user is null
N->>R : navigate('/auth')
else user exists
N->>N : toggle profile dropdown
N->>AC : logout()
AC->>AC : clear token/user/localStorage
N->>R : navigate('/')
end
```

**Diagram sources**
- [Navbar.jsx:173-219](file://biryanibox-frontend/src/components/Navbar.jsx#L173-L219)
- [AuthContext.jsx:122-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L129)

**Section sources**
- [Navbar.jsx:173-219](file://biryanibox-frontend/src/components/Navbar.jsx#L173-L219)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Cart Badge Display
- The cart badge reads the current cart length from the cart context and displays it on the cart icon.
- The cart icon navigates to the cart page.

```mermaid
flowchart TD
A["useCart() -> { cart }"] --> B{"cart.length > 0?"}
B --> |Yes| C["Show badge with count"]
B --> |No| D["Hide badge"]
C --> E["Icon click -> navigate('/cart')"]
D --> E
```

**Diagram sources**
- [Navbar.jsx:162-170](file://biryanibox-frontend/src/components/Navbar.jsx#L162-L170)
- [CartContext.jsx:36-61](file://biryanibox-frontend/src/context/CartContext.jsx#L36-L61)

**Section sources**
- [Navbar.jsx:162-170](file://biryanibox-frontend/src/components/Navbar.jsx#L162-L170)
- [CartContext.jsx:36-61](file://biryanibox-frontend/src/context/CartContext.jsx#L36-L61)

### Profile Dropdown Menu
- The profile dropdown toggles visibility and animates using Framer Motion.
- Contains:
  - Profile Hub link
  - Conditional Dashboard link for staff roles
  - Sign Out action

```mermaid
flowchart TD
Start(["Toggle profile dropdown"]) --> Open{"isProfileOpen?"}
Open --> |Yes| Render["Render dropdown items"]
Open --> |No| Hide["Hide dropdown"]
Render --> ProfileHub["Navigate to /profile"]
Render --> StaffCheck{"user.role !== 'customer'?"}
StaffCheck --> |Yes| Dashboard["Navigate to /dashboard"]
StaffCheck --> |No| Skip["Skip dashboard link"]
Render --> SignOut["Call logout() and navigate('/')"]
```

**Diagram sources**
- [Navbar.jsx:173-219](file://biryanibox-frontend/src/components/Navbar.jsx#L173-L219)

**Section sources**
- [Navbar.jsx:173-219](file://biryanibox-frontend/src/components/Navbar.jsx#L173-L219)

### Order Mode Switching (Dine-In vs Delivery)
- Order mode is persisted in localStorage under `bb_order_mode` and broadcast via a custom event.
- Changing mode requires authentication; otherwise, the user is redirected to the auth page.
- The component listens for global mode change events to keep local state in sync.

```mermaid
flowchart TD
Start(["Click Dine-In or Delivery"]) --> AuthCheck{"user exists?"}
AuthCheck --> |No| Redirect["navigate('/auth')"]
AuthCheck --> |Yes| SetState["setOrderMode(mode)"]
SetState --> Persist["setOrderModeLS(mode)"]
Persist --> Broadcast["window.dispatchEvent('bb_order_mode_change')"]
Broadcast --> Sync["Other components listen and update"]
```

**Diagram sources**
- [Navbar.jsx:14-25](file://biryanibox-frontend/src/components/Navbar.jsx#L14-L25)
- [Navbar.jsx:48-61](file://biryanibox-frontend/src/components/Navbar.jsx#L48-L61)

**Section sources**
- [Navbar.jsx:14-25](file://biryanibox-frontend/src/components/Navbar.jsx#L14-L25)
- [Navbar.jsx:48-61](file://biryanibox-frontend/src/components/Navbar.jsx#L48-L61)

### Scroll-Based Styling Changes and Smooth Scrolling
- On scroll, the navbar applies a translucent background, blur, shadow, and reduced padding.
- Smooth scrolling is implemented for:
  - Home: scrolls to top
  - Menu: resets category params and scrolls to the menu section
  - Other hash sections: scrolls into view after ensuring the correct page

```mermaid
flowchart TD
ScrollEvent["window.scroll"] --> UpdateState["setIsScrolled(window.scrollY > 50)"]
UpdateState --> ApplyStyles["Apply backdrop-blur, shadow, border, padding"]
NavClick["handleNavClick"] --> RouteLogic["navigate or scrollIntoView"]
RouteLogic --> SmoothScroll["behavior: 'smooth'"]
```

**Diagram sources**
- [Navbar.jsx:42-46](file://biryanibox-frontend/src/components/Navbar.jsx#L42-L46)
- [Navbar.jsx:71-111](file://biryanibox-frontend/src/components/Navbar.jsx#L71-L111)

**Section sources**
- [Navbar.jsx:42-46](file://biryanibox-frontend/src/components/Navbar.jsx#L42-L46)
- [Navbar.jsx:71-111](file://biryanibox-frontend/src/components/Navbar.jsx#L71-L111)

### Props Usage and State Management Patterns
- The Navbar does not accept props; it reads configuration from internal state and contexts.
- State patterns include:
  - Local UI state for scroll, mobile menu, profile dropdown, and order mode
  - Context-driven user and cart data
  - LocalStorage persistence for order mode and delivery type
  - Custom window events for cross-component synchronization

**Section sources**
- [Navbar.jsx:27-35](file://biryanibox-frontend/src/components/Navbar.jsx#L27-L35)
- [Navbar.jsx:14-25](file://biryanibox-frontend/src/components/Navbar.jsx#L14-L25)

### Event Handling for Navigation Clicks and Logout
- Navigation clicks handle special cases for Home and Menu, including parameter clearing and section scrolling.
- Logout clears user state and redirects to the home page.

**Section sources**
- [Navbar.jsx:71-117](file://biryanibox-frontend/src/components/Navbar.jsx#L71-L117)

### Integration with React Router
- Uses `useNavigate` for all programmatic navigation.
- Routes are defined in App.jsx, including public routes and protected staff/rider routes.

**Section sources**
- [Navbar.jsx:9](file://biryanibox-frontend/src/components/Navbar.jsx#L9)
- [App.jsx:38-88](file://biryanibox-frontend/src/App.jsx#L38-L88)

## Dependency Analysis
The Navbar depends on:
- React Router for navigation
- Auth context for user state and logout
- Cart context for cart items and table session awareness
- LocalStorage for order mode and delivery type
- Framer Motion for animations

```mermaid
graph LR
Navbar["Navbar.jsx"] --> Router["react-router-dom"]
Navbar --> AuthCtx["AuthContext.jsx"]
Navbar --> CartCtx["CartContext.jsx"]
Navbar --> LS["localStorage"]
Navbar --> Motion["framer-motion"]
AuthCtx --> API["services/api.js"]
CartCtx --> API
```

**Diagram sources**
- [Navbar.jsx:1-10](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L10)
- [AuthContext.jsx:1-4](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L4)
- [CartContext.jsx:1-4](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L4)

**Section sources**
- [Navbar.jsx:1-10](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L10)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

## Performance Considerations
- Use passive scroll listeners where appropriate to avoid layout thrashing.
- Debounce or throttle scroll handlers if additional heavy computations are added.
- Keep animation durations short to maintain responsiveness.
- Avoid unnecessary re-renders by memoizing derived values if the component grows.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- If the cart badge does not update, ensure the cart context is providing the current cart array and that the Navbar is subscribed via `useCart`.
- If order mode does not persist, verify localStorage keys `bb_order_mode` and `bb_delivery_type` are being set and that the custom events are dispatched.
- If logout does not redirect, confirm the logout function clears tokens and the Navbar calls `navigate('/')` afterward.
- If smooth scrolling fails for Menu, ensure the target element with id `menu` exists and that the reset event is dispatched before scrolling.

**Section sources**
- [Navbar.jsx:42-46](file://biryanibox-frontend/src/components/Navbar.jsx#L42-L46)
- [Navbar.jsx:71-111](file://biryanibox-frontend/src/components/Navbar.jsx#L71-L111)
- [AuthContext.jsx:122-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L129)

## Conclusion
The Navbar provides a robust, responsive navigation experience with integrated authentication, cart badge, profile dropdown, and order mode switching. It leverages React Router for navigation, contexts for shared state, and localStorage for persistence. Its design supports customization through adding new links, role-based visibility, and extended interactions while maintaining smooth scrolling and performance.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Customization Examples
- Add a new navigation link:
  - Extend the `navLinks` array with a new entry containing `name` and `href`.
  - Ensure any special routing or scroll behavior is handled in `handleNavClick`.
- Handle different user roles:
  - Use `user.role` to conditionally render links or actions in the profile dropdown.
  - For example, show a Dashboard link only for non-customer roles.
- Extend with additional features:
  - Add a notification bell by consuming a notifications context or service.
  - Integrate analytics tracking on navigation clicks by calling a tracking utility within `handleNavClick`.

[No sources needed since this section provides general guidance]