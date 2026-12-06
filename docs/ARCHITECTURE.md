# SkillSwap Architecture

SkillSwap is a zero-dependency full-stack web application built on **Node.js (ES Modules)**, **SQLite (`node:sqlite`)**, and a modular **Vanilla ES6 Single-Page Application (SPA)** served over HTTP.

## High-Level System Architecture

```mermaid
flowchart LR
  Browser["Browser SPA (public/)"] -->|"HTTP / JSON + Cookie or Bearer"| App["HTTP Entry (src/app.js)"]
  App -->|"Security Headers + Static Assets"| Browser
  App -->|"API Routes (/api/*)"| Router["REST Router (src/routes/api.js)"]
  Router -->|"Rate Limit Check"| Security["RateLimiter (src/middleware/security.js)"]
  Router -->|"Domain Calls"| Service["SkillSwapService (src/services/skillswapService.js)"]
  Service -->|"Validation"| Validators["Validators (src/utils/validators.js)"]
  Service -->|"BEGIN IMMEDIATE / Prepared SQL"| DB["SQLite (node:sqlite DatabaseSync)"]
```

## Layer Responsibilities

1. **Presentation Layer (`public/`)**
   - `public/index.html` & `public/css/styles.css`: Responsive layout, CSS custom property design tokens, light/dark themes.
   - `public/js/api.js`: Fetch wrapper normalizing JSON responses and HTTP errors.
   - `public/js/state.js`: Client-side application state store.
   - `public/js/ui.js`: HTML escaping (`esc()`), modal lifecycle (including Escape-key dismissal), toast notifications, and formatting helpers.
   - `public/js/views/*.js`: Feature views (`explore.js`, `matches.js`, `swaps.js`, `profile.js`, `authModal.js`).

2. **HTTP & Security Boundary (`src/app.js`, `src/middleware/security.js`, `src/utils/http.js`, `src/utils/logger.js`)**
   - Applies HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and strict `Content-Security-Policy` on HTML responses).
   - Serves static assets with path-traversal protection and SPA route fallback.
   - Parses JSON request bodies with a 1 MB limit and structured `AppError` handling.
   - Emits structured JSON request logs (`method`, `path`, `status`, `durationMs`).

3. **Routing & Authentication (`src/routes/api.js`, `src/utils/auth.js`)**
   - Extracts authentication from either `Authorization: Bearer <token>` or `HttpOnly` cookie `skillswap_token`.
   - Enforces per-IP fixed-window rate limiting on `/api/auth/login` and `/api/auth/register`.
   - Validates route ID parameters before delegating to the service layer.

4. **Domain & Persistence Layer (`src/services/skillswapService.js`, `src/utils/validators.js`, `src/db/`)**
   - Encapsulates business rules: user registration, skill CRUD, smart mutual matching, swap status state machine, messaging, and post-session reviews.
   - Executes credit mutations (`escrow_hold`, `refund`, `session_earned`) inside `BEGIN IMMEDIATE` SQLite transactions (`withTransaction`) to prevent double-spending and ensure ledger consistency.

## Request & Credit Escrow Lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: "POST /api/swaps (credits held in escrow)"
  pending --> accepted: "Provider accepts"
  pending --> declined: "Provider declines (credits refunded)"
  pending --> cancelled: "Requester cancels (credits refunded)"
  accepted --> completed: "Participant marks completed (credits paid to provider)"
  accepted --> cancelled: "Participant cancels (credits refunded)"
```
