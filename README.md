# SkillSwap

**A peer-to-peer skill sharing and mutual mentorship platform.**

🌐 **Live Demo:** https://skillswap-xmy2.onrender.com

📂 **Source Code:** https://github.com/Aparnaxa/SkillSwap

> **Note:** SkillSwap is currently a functional prototype developed for academic and demonstration purposes. Some features are still under development. The free hosting instance may take approximately 50 seconds or longer to respond after inactivity.

## Project Overview

**SkillSwap** enables members of a community to exchange knowledge without monetary invoices. Every new member receives **5 welcome Skill Credits** so they can immediately book a session to learn a new skill, or teach what they know to earn credits for future learning. For 1-on-1 matches where two members each teach what the other wants to learn, SkillSwap also supports **0-credit direct mutual skill swaps**.

## Problem Statement

Traditional tutoring and mentorship marketplaces create high financial barriers for learners while underutilizing the diverse practical skills peers already possess. At the same time, informal "let's trade skills" arrangements often break down due to:
- Lack of structured scheduling and clear session status tracking
- No fair accounting when exchanges are asymmetric (A teaches B, B teaches C)
- Missing accountability and trust signals after sessions finish

SkillSwap solves this with an **atomic SQLite credit escrow ledger**, **mutual swap matching**, **per-session messaging**, and **verified post-session reviews**.

---

## Key Features

- **Skill Marketplace & Discovery**: Search by keyword, tags, or mentor name; filter by category, proficiency level (`Beginner`, `Intermediate`, `Advanced`), and session format (`Online`, `In-Person`, `Hybrid`); sort by rating, popularity, credit cost, or recency.
-- **Rule-Based Mutual Matching:** Compares users' offered skills and learning goals using skill names, categories and matching scores to identify compatible mentors and highlight two-way mutual matches. This is currently a rule-based implementation, not a machine learning model.
- **Atomic Credit Escrow & Ledger**:
  - Booking a paid session reserves credits in escrow (`escrow_hold`).
  - Declining or cancelling a pending/accepted session automatically refunds the requester (`refund`).
  - Completing an accepted session transfers credits to the mentor (`session_earned`).
  - Every balance change is recorded in `credit_transactions` inside `BEGIN IMMEDIATE` transactions.
- **Direct Mutual Barter**: Propose a 0-credit 1-on-1 exchange by offering one of your own active skill listings.
- **In-App Session Messaging**: Coordinate logistics per swap with unread message counters that clear automatically when read.
- **Verified Post-Session Reviews**: Booking learners can submit one 1–5 star rating and review per completed swap, updating mentor and skill ratings dynamically.
- **Responsive Light/Dark SPA**: Clean, responsive UI with 1-click demo member sign-in, modals with Escape-key support, and XSS-safe rendering.

---

## Technology Stack

This repository intentionally uses Node.js standard library APIs with **zero third-party runtime dependencies**:

- **Backend Runtime**: Node.js (`>=22.5.0`, tested on `v26.13.1`, ES Modules)
- **HTTP Server & Routing**: `node:http` with custom REST router and static SPA server
- **Database**: SQLite via built-in `node:sqlite` (`DatabaseSync`) with WAL mode, `PRAGMA foreign_keys = ON`, and `BEGIN IMMEDIATE` transactions
- - **Authentication & Cryptography:** Node.js `node:crypto` with salted scrypt password hashing, constant-time comparisons using `timingSafeEqual`, and HMAC-SHA256 signed session tokens delivered through HttpOnly cookies or Bearer-token authentication.
- **Frontend**: HTML5, CSS3 (custom properties, responsive CSS Grid, light/dark themes), and modular Vanilla ES6 JavaScript (`public/js/`)
- **Testing & CI**: Built-in `node:test` + `node:assert/strict` and GitHub Actions

---

## Architecture Overview

```text
Browser SPA (public/)
   │  fetch() + HttpOnly Cookie / Bearer Token
   ▼
HTTP Server & Security Headers (src/app.js, src/middleware/security.js)
   │  Security headers, CSP, JSON body parsing, structured logging
   ▼
REST API Router (src/routes/api.js)
   │  Auth extraction, ID validation, per-IP auth rate limiting
   ▼
Domain Service & Validators (src/services/skillswapService.js, src/utils/validators.js)
   │  Business rules, smart matching, swap state machine
   ▼
SQLite Persistence (src/db/connection.js, src/db/schema.js, src/db/seed.js)
```

For detailed diagrams and module responsibilities, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Database Design

The relational SQLite schema consists of 7 normalized tables with foreign-key cascades and check constraints:
- `users` — member accounts, salted password hashes, profile metadata, and non-negative `credits` balance
- `skills` — offered mentoring sessions (`level`, `format`, `duration_minutes`, `credits_cost`, `tags`, `is_active`)
- `wanted_skills` — learning goals used by the Smart Matcher
- `swaps` — session bookings and direct barter proposals (`pending`, `accepted`, `completed`, `declined`, `cancelled`)
- `messages` — per-swap conversation threads with `is_read` tracking
- `reviews` — unique post-completion ratings (`1–5`) and comments per swap
- `credit_transactions` — immutable audit ledger (`welcome_bonus`, `escrow_hold`, `session_earned`, `refund`)

Full ER diagram and column constraints are documented in [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md).

---

## Installation

### Prerequisites

- **Node.js `>=22.5.0`** (required for built-in `node:sqlite` and `node:test`)

### Clone & Setup

```bash
git clone https://github.com/Aparnaxa/SkillSwap.git
cd SkillSwap
```

No `npm install` step is needed because the project has zero external dependencies.

---

## Environment Setup

Copy the example environment file to `.env` for local customization:

```bash
cp .env.example .env
```

Available environment variables (loaded automatically by `src/config.js`):

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode (`development`, `test`, `production`) |
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3000` | HTTP port |
| `SKILLSWAP_DB_PATH` | `./data/skillswap.db` | SQLite database file path |
| `SKILLSWAP_SECRET` | dev fallback (required in `production`) | HMAC secret for signing session tokens |
| `SESSION_TTL_SECONDS` | `604800` | Session token lifetime (7 days) |
| `WELCOME_CREDITS` | `5` | Starting credits granted to new accounts |
| `LOG_LEVEL` | `info` (`silent` under `node --test`) | Logger threshold (`debug`, `info`, `warn`, `error`, `silent`) |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` | Auth rate-limit window (15 minutes) |
| `AUTH_RATE_LIMIT_MAX` | `40` | Max auth attempts per IP per window |

> **Note:** When `NODE_ENV=production`, `SKILLSWAP_SECRET` must be set to a non-default secret or startup will fail fast.

---

## Running Instructions

### Start the Server

```bash
node src/server.js
```

On Windows PowerShell (if `npm.ps1` execution policy is restricted, use `npm.cmd`):

```powershell
npm.cmd start
```

On first run, `src/server.js` creates `data/skillswap.db`, initializes the schema, and seeds demo data automatically if the `users` table is empty. Open **`http://127.0.0.1:3000`** in your browser.

### Development Watch Mode

```bash
node --watch src/server.js
```

### Reset & Re-seed Demo Data

```bash
node src/db/seed.js --reset
```

---

## Demo Access

The application includes seeded demonstration accounts for local development and evaluation.

For security reasons, shared demo credentials are not published in this repository. To explore the application, run it locally and use the available demonstration sign-in functionality.

Demo accounts are intended for testing purposes only and should not be used for real personal information or transactions.

| Member | Email | Location | Seeded Credits |
| --- | --- | --- | --- |
| Maya Lin | `maya@skillswap.demo` | San Francisco, CA | 7 |
| Sofia Morales | `sofia@skillswap.demo` | Austin, TX | 4 |
| Alex Rivera | `alex@skillswap.demo` | Brooklyn, NY | 3 |
| Priya Patel | `priya@skillswap.demo` | Seattle, WA | 5 |
| Marcus Vance | `marcus@skillswap.demo` | Chicago, IL | 4 |
| Elena Rostova | `elena@skillswap.demo` | Portland, OR | 5 |
| Noah Kim | `noah@skillswap.demo` | Toronto, Canada | 4 |
| David Okafor | `david@skillswap.demo` | London, UK | 4 |

---

## API Documentation

Full endpoint documentation, authentication rules, and error formats are available in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

---

## Testing

Run the complete automated test suite (`tests/api.test.js` and `tests/security_and_reliability.test.js`):

```bash
node --test tests/*.test.js
```

On Windows PowerShell:

```powershell
npm.cmd test
```

The test suite verifies:
- Static SPA serving, security headers, CSP, cookie logout, and path-traversal protection
- Registration, welcome bonus ledger, login, and auth rate limiting (`429`)
- Profile updates, public profiles, skill CRUD, search/filters, and ownership authorization (`403`)
- Smart mutual matching
- Atomic credit escrow, cancellation/decline refunds, completion payouts, and 0-credit direct barter
- Per-swap messaging, unread counts, and verified reviews
- Input validation (`400`) and file-backed SQLite persistence across reopen

---

## Screenshots

UI screenshots can be stored in [screenshots/](screenshots/README.md). Capture screens from your running `http://127.0.0.1:3000` instance and add image embeds here once captured.

---

## Live Deployment

SkillSwap is deployed as a Node.js web service on Render.

- **Live Application:** https://skillswap-xmy2.onrender.com
- **Source Repository:** https://github.com/Aparnaxa/SkillSwap
- **Hosting Platform:** Render
- **Runtime:** Node.js

> **Deployment note:** SkillSwap is currently a functional prototype intended for academic demonstration and testing. The application uses SQLite with local application storage. Data may not persist across service restarts or redeployments on ephemeral hosting. Persistent storage and production-grade database hosting are planned improvements.

## Future Improvements

See [ROADMAP.md](ROADMAP.md) for the breakdown between currently implemented features and planned enhancements (semantic matching, real-time SSE/WebSocket notifications, FTS5 search, user verification, Docker deployment, and accessibility improvements).

---

## Security, Contributions & License

- **Security:** To report vulnerabilities or review implemented security controls, see [SECURITY.md](SECURITY.md).
- **Contributing:** For contribution guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md).
- **License:** This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.