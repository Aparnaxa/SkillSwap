# SkillSwap Roadmap

This document clearly separates **what is currently implemented and tested** in the codebase from **planned future enhancements** for ongoing development.

---

## Currently Implemented

- **Authentication & Sessions**: Account registration and sign-in with salted `scrypt` password hashing, constant-time signature checks, HMAC-SHA256 tokens (`HttpOnly; SameSite=Lax` cookies and Bearer support), plus per-IP rate limiting on `/api/auth/login` and `/api/auth/register`.
- **Member Profiles & Public Views**: Editable profile fields (`name`, `bio`, `location`, `timezone`, `availability`, `avatarColor`) and public mentor profiles displaying offered skills, wanted skills, session stats, and reviews.
- **Skill Marketplace & CRUD**: Full create, edit, and delete/soft-archive support for offered skills; search and filtering by keyword, category, level, format, max credits, and sort order.
- **Learning Goals & Smart Matcher**: Wanted-skills tracking and rule/keyword-based matching (`GET /api/matches`) that ranks compatible mentors and flags 2-way **Mutual Matches**.
- **Time-Banking Escrow & Direct Barter**: Atomic SQLite transactions (`BEGIN IMMEDIATE`) handling 5-credit welcome bonuses, escrow holds on booking, automatic refunds on decline/cancellation, mentor payouts on completion, and 0-credit direct mutual skill barters (`offeredSkillId`).
- **Session Lifecycle & In-App Messaging**: State transitions (`pending` → `accepted` → `completed`, or `declined`/`cancelled`), per-swap message threads, and unread message counters.
- **Post-Session Reviews**: One verified 1–5 star review per completed swap from the booking learner, dynamically aggregated into skill and mentor ratings.
- **SPA Frontend & Security Baseline**: Responsive ES6 Vanilla JS SPA with light/dark theme toggle, `esc()` XSS sanitization, CSP headers (`script-src 'self'`), and Escape-to-close accessible modals.
- **Automated Testing & CI**: 14 integration tests across `tests/api.test.js` and `tests/security_and_reliability.test.js`, plus GitHub Actions CI.

---

## Planned Future Enhancements

### 1. Improved Skill Recommendation Algorithm
- Replace simple token/category matching with weighted TF-IDF or embedding-based semantic similarity (e.g., matching "Frontend" with "React" or "CSS" even without exact word overlap).
- Incorporate timezone overlap, availability windows, and historical completion rates into match scoring.

### 2. Real-Time Notifications
- Add Server-Sent Events (SSE) or WebSockets (`ws`) to push instant notifications when a swap is requested, accepted, completed, or when a new chat message arrives without manual refresh.
- Add optional email notifications (digest or transactional alerts) via an external SMTP provider.

### 3. Better Messaging Experience
- Support real-time typing/delivery indicators, message pagination for long threads, and pre-session meeting link / calendar `.ics` attachment helpers.
- Add standalone direct inquiry threads before formally committing credits to a swap request.

### 4. User Verification & Trust Controls
- Email verification tokens during registration and password reset flows.
- Optional portfolio/GitHub/LinkedIn link verification and community reporting/moderation queues.
- Database-backed session revocation list (`sessions` table) to support multi-device sign-out and immediate token invalidation.

### 5. Advanced Search & Discovery
- SQLite `FTS5` full-text search virtual tables with snippet highlighting and typo tolerance.
- Filter by timezone overlap, mentor availability windows, minimum rating, and mutual-swap availability.

### 6. Deployment & Infrastructure
- Multi-stage `Dockerfile` and `docker-compose.yml` with persistent volume mounting for `data/skillswap.db` and automated SQLite backups (`sqlite3 .backup` / Litestream).
- Reverse-proxy TLS termination configuration (Caddy or Nginx) for HTTPS in production.

### 7. Performance Improvements
- Add pagination (`limit`/`offset` or cursor-based) on `/api/skills`, `/api/swaps`, and `/api/credits/transactions` for larger datasets.
- Precompute or cache skill rating aggregates and HTTP `ETag` caching on static assets and public metadata.

### 8. Accessibility (a11y)
- Full keyboard focus trapping inside open modals (`modal-root`), ARIA live announcements for async toast updates, and automated WCAG AA contrast/axe-core checks in CI.

### 9. Monitoring & Observability
- Add `/api/health/ready` verifying SQLite read/write connectivity, request correlation IDs (`X-Request-Id`), and Prometheus-compatible metrics or structured log shipping.
