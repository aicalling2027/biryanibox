# TableQR Component

<cite>
**Referenced Files in This Document**
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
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
The TableQR component generates QR codes that link customers to a table-specific menu and ordering flow. It is used by the restaurant dashboard to create, preview, download, print, and copy QR links for each table. When scanned, the QR directs the customer’s browser to the storefront with a table identifier, enabling table session management, waiter assignment, order mode context, and integration with the main ordering system.

This document explains:
- How QR codes are generated and what URL they encode.
- How table number assignment works.
- How order mode context is determined from the QR.
- How the frontend integrates with backend table and order services.
- How to customize appearance, add branding, track table status, and extend the component for different layouts or configurations.

## Project Structure
The TableQR feature spans the frontend component, the dashboard UI, and backend routes for tables and orders.

```mermaid
graph TB
subgraph "Frontend"
D["Dashboard.jsx"]
TQ["TableQR.jsx"]
end
subgraph "Backend"
TR["routes/tables.js"]
OR["routes/orders.js"]
end
D --> TQ
D --> TR
TQ --> |"Generates QR URL"| TR
OR --> |"Creates orders<br/>Updates table status"| TR
```

**Diagram sources**
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

**Section sources**
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

## Core Components
- TableQRModal: Renders a modal with a high-resolution QR code, the encoded URL, and actions to download PNG, print, and copy the link.
- TableQRThumb: A compact thumbnail preview of the QR code shown on each table card in the dashboard.
- tableMenuUrl: Builds the storefront URL with the table identifier as a query parameter.
- tableDisplayName: Derives a human-friendly label for display and filenames.

Key responsibilities:
- Generate QR data URLs using qrcode library options for size, margin, error correction, and colors.
- Provide safe clipboard copy and printable output.
- Surface errors during generation and provide fallbacks.

**Section sources**
- [TableQR.jsx:15-25](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L25)
- [TableQR.jsx:29-53](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L53)
- [TableQR.jsx:55-211](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L211)

## Architecture Overview
The QR flow connects the dashboard UI to the storefront URL and the backend ordering pipeline.

```mermaid
sequenceDiagram
participant Staff as "Staff Dashboard"
participant Modal as "TableQRModal"
participant Storefront as "Storefront URL"
participant Orders as "Orders API"
participant Tables as "Tables API"
Staff->>Modal : Open QR for a table
Modal->>Modal : Build URL via tableMenuUrl()
Modal->>Modal : Generate QR data URL (qrcode)
Staff->>Storefront : Scan QR → opens ?table=...
Storefront->>Orders : POST /api/orders/guest { items, table_number }
Orders->>Tables : Resolve waiter and validate table
Orders->>Tables : Update table status to occupied (dine-in)
Orders-->>Storefront : Order created + tracking id
Storefront-->>Customer : Show order tracker
```

**Diagram sources**
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [TableQR.jsx:68-78](file://biryanibox-frontend/src/components/TableQR.jsx#L68-L78)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)

## Detailed Component Analysis

### TableQRModal
Renders the full-screen modal with:
- High-resolution QR image.
- Encoded URL preview.
- Download PNG action.
- Print action that builds a minimal printable page.
- Copy link action with feedback.
- Error handling when QR generation fails.

Customization points:
- QR dimensions, margins, error correction level, and colors are passed to the QR generator.
- Print layout includes title, subtitle, image, and URL text.
- File naming uses the table display name.

```mermaid
flowchart TD
Start(["Open TableQRModal"]) --> BuildURL["Build URL with tableMenuUrl(table)"]
BuildURL --> GenQR["Generate QR data URL<br/>width=900, margin=2, ECC=M, colors"]
GenQR --> Success{"QR generated?"}
Success --> |Yes| ShowQR["Show QR image"]
Success --> |No| ShowError["Show error message"]
ShowQR --> Actions["Actions: Download PNG | Print | Copy Link"]
ShowError --> Actions
Actions --> End(["Close or repeat"])
```

**Diagram sources**
- [TableQR.jsx:55-211](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L211)

**Section sources**
- [TableQR.jsx:55-211](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L211)

### TableQRThumb
A lightweight thumbnail used inside table cards:
- Generates a small QR data URL for quick preview.
- Shows a placeholder icon while loading.
- Hover overlay indicates download availability.

Usage:
- Rendered per table row in the dashboard.
- Clicking opens the full TableQRModal.

**Section sources**
- [TableQR.jsx:29-53](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L53)
- [Dashboard.jsx:2397](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2397)

### URL Generation and Display Name
- tableMenuUrl constructs the storefront URL with a table query parameter derived from table_number or label.
- tableDisplayName normalizes labels into friendly names like “Table N” or keeps custom labels.

Environment configuration:
- The storefront origin can be overridden via VITE_PUBLIC_URL so local dashboards generate production-ready QR links.

**Section sources**
- [TableQR.jsx:9-18](file://biryanibox-frontend/src/components/TableQR.jsx#L9-L18)
- [TableQR.jsx:20-25](file://biryanibox-frontend/src/components/TableQR.jsx#L20-L25)

### Integration with Dashboard
The dashboard:
- Opens TableQRModal for a selected table after creation or update.
- Provides forms to add/edit tables, assign waiters, and set capacity/type.
- Displays table statuses and allows manual updates.

Integration points:
- Calls tables API to create/update tables.
- Sets qrTable state to open the QR modal.

**Section sources**
- [Dashboard.jsx:2000-2047](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2000-L2047)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [Dashboard.jsx:2397](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2397)

### Backend Table Management
The tables route supports:
- Listing active tables and available tables.
- Creating tables with auto-assigned table_number.
- Updating labels, capacity, type, and waiter assignments.
- Assigning waiters by zone or bulk.
- Deactivating tables.

Status updates:
- PATCH /api/tables/:id/status changes table status with role-based permissions.

Waiter assignment:
- Waiters can only update their assigned tables.
- Managers/owners can assign/unassign waiters across zones.

**Section sources**
- [tables.js:50-85](file://biryanibox-backend/routes/tables.js#L50-L85)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:179-256](file://biryanibox-backend/routes/tables.js#L179-L256)
- [tables.js:258-348](file://biryanibox-backend/routes/tables.js#L258-L348)

### Order Creation and Table Session Flow
When a customer scans the QR:
- The storefront sends an order request with table_number and items.
- The backend validates guest-only dine-in rules and resolves the numeric table number.
- If no waiter is provided, the backend assigns one based on the table’s waiter_id.
- For dine-in orders, the table status is updated to occupied immediately.
- Notifications are sent to chefs, managers/owners, and relevant waiters/riders.

Order modes:
- Dine-in: immediate kitchen notification; table becomes occupied.
- Pickup/Takeaway: routed to the delivery/pickup waiter.
- Delivery: routed to the delivery waiter and riders.

Public tracking:
- Guests can track orders without authentication using the order id returned at creation.

**Section sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [orders.js:436-465](file://biryanibox-backend/routes/orders.js#L436-L465)

## Dependency Analysis
The TableQR component depends on:
- Environment variables for storefront origin.
- QR generation library for data URLs.
- Dashboard state to open the modal and pass the table object.
- Backend tables and orders APIs for persistence and workflow.

```mermaid
classDiagram
class TableQRModal {
+props : table, onClose
-url : string
-name : string
-dataUrl : string
-error : string
-copied : boolean
+handleCopy()
+handlePrint()
+handleDownload()
}
class TableQRThumb {
+props : table, onOpen
-src : string
-url : string
}
class Dashboard {
+qrTable : table
+setQrTable(table)
+openAddTable()
+handleSaveEdit()
}
class TablesAPI {
+get()
+create(data)
+update(id, data)
+patchStatus(id, status)
}
class OrdersAPI {
+postGuest(data)
+track(orderId)
}
TableQRModal --> TablesAPI : "uses table data"
TableQRThumb --> TablesAPI : "uses table data"
Dashboard --> TableQRModal : "renders"
Dashboard --> TablesAPI : "creates/updates tables"
OrdersAPI --> TablesAPI : "resolves waiter & status"
```

**Diagram sources**
- [TableQR.jsx:29-53](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L53)
- [TableQR.jsx:55-211](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L211)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:50-153](file://biryanibox-backend/routes/tables.js#L50-L153)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

**Section sources**
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:50-153](file://biryanibox-backend/routes/tables.js#L50-L153)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

## Performance Considerations
- QR generation is synchronous in effect but uses promises; avoid generating large QR images too frequently.
- Thumbnail uses a smaller width and margin to reduce rendering cost.
- Modal uses a larger width and error correction level suitable for printing.
- Clipboard operations should handle failures gracefully and show user feedback.
- Printing creates a new window and minimal DOM; keep styles simple for fast render.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- QR not generating: Check network and environment; ensure VITE_PUBLIC_URL is set correctly for production QRs.
- Copy failed: Use the displayed URL and copy manually if clipboard access is denied.
- Unknown table on order: Ensure the table exists and is active; rescan the correct QR.
- Table status not updating: Verify dine-in order path and backend status update logic.

**Section sources**
- [TableQR.jsx:68-78](file://biryanibox-frontend/src/components/TableQR.jsx#L68-L78)
- [TableQR.jsx:82-90](file://biryanibox-frontend/src/components/TableQR.jsx#L82-L90)
- [orders.js:631-661](file://biryanibox-backend/routes/orders.js#L631-L661)
- [orders.js:759-762](file://biryanibox-backend/routes/orders.js#L759-L762)

## Conclusion
The TableQR component provides a robust, customizable way to generate table QR codes that integrate seamlessly with the ordering system. It handles URL construction, QR rendering, and user actions while relying on backend services for table management and order processing. With clear extension points, it can be adapted for different branding, layouts, and restaurant configurations.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Customizing QR Appearance
- Adjust QR dimensions, margins, error correction level, and colors in the modal and thumbnail generators.
- Modify print layout content and styling to include logos or instructions.
- Customize file naming by changing the table display name logic.

**Section sources**
- [TableQR.jsx:33-40](file://biryanibox-frontend/src/components/TableQR.jsx#L33-L40)
- [TableQR.jsx:68-78](file://biryanibox-frontend/src/components/TableQR.jsx#L68-L78)
- [TableQR.jsx:92-132](file://biryanibox-frontend/src/components/TableQR.jsx#L92-L132)

### Adding Table-Specific Branding
- Extend tableDisplayName to include brand tags or prefixes.
- Inject branding into the print layout by adding elements before the QR image.
- Use table.type or custom fields to vary branding per zone or table category.

**Section sources**
- [TableQR.jsx:20-25](file://biryanibox-frontend/src/components/TableQR.jsx#L20-L25)
- [TableQR.jsx:92-132](file://biryanibox-frontend/src/components/TableQR.jsx#L92-L132)

### Implementing Table Status Tracking
- Use PATCH /api/tables/:id/status to update table status from the dashboard.
- Rely on order creation to automatically mark dine-in tables as occupied.
- Filter available tables via GET /api/tables/available for UI states.

**Section sources**
- [tables.js:63-74](file://biryanibox-backend/routes/tables.js#L63-L74)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [orders.js:759-762](file://biryanibox-backend/routes/orders.js#L759-L762)

### Extending for Different Table Layouts or Configurations
- Support additional table types beyond regular and vip by extending validation and UI options.
- Add custom fields to table objects and propagate them through tableMenuUrl and display logic.
- Integrate zone-based waiter assignment using existing bulk endpoints.

**Section sources**
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:199-256](file://biryanibox-backend/routes/tables.js#L199-L256)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)