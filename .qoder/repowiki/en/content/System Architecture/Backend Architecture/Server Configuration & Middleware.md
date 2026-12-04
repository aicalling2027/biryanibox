# Server Configuration & Middleware

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [package.json](file://biryanibox-backend/package.json)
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
This document explains how the Express server is initialized and configured, focusing on CORS policy with dynamic origin validation, JSON and URL-encoded body parsing limits, request routing, error handling middleware, and global error catching patterns. It also provides guidance for middleware composition order, security headers, performance settings, CORS enforcement, input validation strategies, and error sanitization.

## Project Structure
The backend entry point initializes Express, loads environment configuration, configures CORS, parses request bodies, mounts API routes, registers a root health endpoint, and installs a global error handler before starting the HTTP server. Background jobs are started after the server begins listening.

```mermaid
graph TB
A["server.js<br/>Express app bootstrap"] --> B["CORS middleware<br/>dynamic origin check"]
A --> C["Body parsers<br/>JSON + URL-encoded"]
A --> D["Route modules<br/>/api/*"]
A --> E["Root endpoint<br/>GET /"]
A --> F["Global error handler<br/>errorHandler.js"]
A --> G["Background jobs<br/>reservation + catering"]
H["package.json<br/>dependencies"] --> A
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components
- CORS policy with dynamic origin validation and Vercel deployment detection.
- JSON body parser with a 10 MB limit.
- URL-encoded body parser with extended mode enabled.
- Route mounting under `/api/*`.
- Global error handling middleware.
- Environment-driven client URL support used across authentication flows.

Key implementation references:
- CORS setup and allowed origins: [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- Body parsing configuration: [server.js:44-45](file://biryanibox-backend/server.js#L44-L45)
- Route mounting: [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- Root health endpoint: [server.js:77-78](file://biryanibox-backend/server.js#L77-L78)
- Error handler integration: [server.js:78](file://biryanibox-backend/server.js#L78), [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- Client URL usage in auth routes: [auth.js:467-468](file://biryanibox-backend/routes/auth.js#L467-L468)

**Section sources**
- [server.js:14-87](file://biryanibox-backend/server.js#L14-L87)
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [auth.js:467-468](file://biryanibox-backend/routes/auth.js#L467-L468)

## Architecture Overview
The request lifecycle passes through CORS, body parsers, route handlers, and finally the global error handler. The CORS function performs strict origin checks while allowing non-browser requests and any Vercel deployment origin.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant Server as "Express server.js"
participant CORS as "CORS middleware"
participant Routes as "Route handlers"
participant Err as "errorHandler.js"
Browser->>Server : HTTP Request
Server->>CORS : Check Origin
alt Allowed or no Origin header
CORS-->>Server : Allow
Server->>Routes : Parse body + dispatch
Routes-->>Server : Response or throw
else Disallowed Origin
CORS-->>Server : Deny (no CORS headers)
Server-->>Browser : Blocked by browser
end
Server->>Err : Unhandled errors
Err-->>Browser : Sanitized error response
```

**Diagram sources**
- [server.js:14-45](file://biryanibox-backend/server.js#L14-L45)
- [server.js:47-78](file://biryanibox-backend/server.js#L47-L78)
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)

## Detailed Component Analysis

### CORS Policy and Dynamic Origin Validation
- Allowed origins include local development URLs, known production domains, and additional values from `CLIENT_URL` split by commas.
- Origins are normalized by trimming whitespace and removing trailing slashes.
- Requests without an `Origin` header are permitted to support server-to-server clients.
- Any Vercel deployment URL matching the expected pattern is accepted.
- Credentials are enabled; only specific methods and headers are allowed.

```mermaid
flowchart TD
Start(["Request enters CORS"]) --> HasOrigin{"Has 'Origin' header?"}
HasOrigin --> |No| Allow["Allow request"]
HasOrigin --> |Yes| Normalize["Normalize origin<br/>trim + remove trailing slash"]
Normalize --> InList{"In ALLOWED_ORIGINS?"}
InList --> |Yes| Allow
InList --> |No| IsVercel{"Matches Vercel pattern?"}
IsVercel --> |Yes| Allow
IsVercel --> |No| Block["Block (no CORS headers)"]
```

**Diagram sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### JSON Parsing Limits and URL Encoding Configuration
- JSON body size is limited to 10 MB via the JSON parser.
- URL-encoded bodies are parsed with extended mode enabled.
- These parsers run before route handlers so `req.body` is available.

Practical implications:
- Large payloads up to 10 MB can be processed.
- Form submissions using `application/x-www-form-urlencoded` are supported.

**Section sources**
- [server.js:44-45](file://biryanibox-backend/server.js#L44-L45)

### Request Routing and Composition Order
- All API routes are mounted under `/api/*`, keeping endpoints organized by feature.
- The root endpoint returns a simple status message.
- The global error handler is registered last, ensuring it catches unhandled errors from earlier middleware and routes.

Recommended composition order:
1. CORS
2. Body parsers
3. Feature routes
4. Health/root endpoints
5. Global error handler

**Section sources**
- [server.js:47-78](file://biryanibox-backend/server.js#L47-L78)

### Error Handling Middleware Integration and Global Error Catching
- The error handler normalizes common error types into user-friendly messages and appropriate status codes.
- It handles cast errors, duplicate key conflicts, and validation errors.
- It always responds with a consistent JSON shape containing `success` and `message`.

```mermaid
flowchart TD
Enter(["Error thrown"]) --> Cast{"CastError?"}
Cast --> |Yes| NotFound["404 Resource not found"]
Cast --> |No| Dup{"Duplicate key code 11000?"}
Dup --> |Yes| Conflict["400 Field already exists"]
Dup --> |No| Valid{"ValidationError?"}
Valid --> |Yes| BadReq["400 Validation errors joined"]
Valid --> |No| Default["500 Server Error"]
NotFound --> Respond["Send sanitized JSON"]
Conflict --> Respond
BadReq --> Respond
Default --> Respond
```

**Diagram sources**
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)

**Section sources**
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)

### Security Headers Setup
- No explicit security headers are set at the application level in the analyzed files.
- For production hardening, consider adding headers such as `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` before routes.

[No sources needed since this section provides general guidance]

### Performance Optimization Settings
- JSON body size is capped at 10 MB to prevent excessive memory use.
- URL encoding uses extended mode for nested objects.
- Background jobs run after the server starts listening to avoid blocking startup.

[No sources needed since this section provides general guidance]

### CORS Policy Enforcement and Request Validation Strategies
- CORS enforces an allowlist plus Vercel wildcard acceptance and permits non-origin requests for server-to-server calls.
- Input validation is performed within route handlers, including email normalization, password length checks, OTP verification, and role resolution.

Examples of validation patterns:
- Email normalization and format checks.
- Password minimum length enforcement.
- OTP expiry and safe comparison.
- Role resolution and privilege checks.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [auth.js:31-53](file://biryanibox-backend/routes/auth.js#L31-L53)
- [auth.js:183-249](file://biryanibox-backend/routes/auth.js#L183-L249)
- [auth.js:253-315](file://biryanibox-backend/routes/auth.js#L253-L315)
- [auth.js:319-381](file://biryanibox-backend/routes/auth.js#L319-L381)
- [auth.js:384-422](file://biryanibox-backend/routes/auth.js#L384-L422)

### Error Sanitization Techniques
- The global error handler strips internal details and returns a uniform JSON structure.
- Specific database and validation errors are mapped to concise messages.
- Sensitive fields like passwords and tokens are excluded from responses in route handlers.

**Section sources**
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [auth.js:430-438](file://biryanibox-backend/routes/auth.js#L430-L438)

## Dependency Analysis
The backend depends on Express, CORS, dotenv, Prisma client, and several utilities. The package manifest lists core runtime dependencies that influence server behavior.

```mermaid
graph LR
Pkg["package.json"] --> Expr["express"]
Pkg --> Cors["cors"]
Pkg --> Dotenv["dotenv"]
Pkg --> Prisma["@prisma/client"]
Pkg --> Jwt["jsonwebtoken"]
Pkg --> Multer["multer"]
Pkg --> Mail["nodemailer"]
Pkg --> Resend["resend"]
Pkg --> Validator["express-validator"]
```

**Diagram sources**
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Performance Considerations
- Keep CORS early to short-circuit disallowed origins quickly.
- Place body parsers before routes to ensure `req.body` availability.
- Use the 10 MB JSON limit judiciously; consider per-route limits if some endpoints accept large uploads.
- Avoid heavy work in global middleware; keep it focused on cross-cutting concerns.
- Background jobs should start after the server is ready to avoid startup delays.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:

- CORS blocked requests:
  - Ensure the frontend origin is included in `ALLOWED_ORIGINS` or matches the Vercel pattern.
  - Verify `CLIENT_URL` contains the correct comma-separated list without trailing slashes.
  - Confirm credentials and allowed headers/methods match the client’s requests.

- JSON payload too large:
  - Increase the JSON limit if necessary, but balance against memory constraints.
  - Validate content type and size at the route level for stricter control.

- URL-encoded forms not parsed:
  - Ensure `extended: true` is set and the request uses `application/x-www-form-urlencoded`.

- Errors not reaching the handler:
  - Confirm the error handler is registered after routes.
  - Ensure async route handlers pass errors to `next(err)` or return promises that reject.

- Client URL mismatches in auth flows:
  - Verify `CLIENT_URL` is set correctly for password reset links and other redirects.

**Section sources**
- [server.js:14-45](file://biryanibox-backend/server.js#L14-L45)
- [server.js:47-78](file://biryanibox-backend/server.js#L47-L78)
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [auth.js:467-468](file://biryanibox-backend/routes/auth.js#L467-L468)

## Conclusion
The server configuration establishes a secure and predictable request pipeline: CORS with dynamic origin validation, bounded JSON parsing, structured route mounting, and robust global error handling. Input validation occurs within route handlers, and sensitive data is sanitized in responses. For production readiness, add security headers, refine per-route limits, and monitor background job health.