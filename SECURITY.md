# Security Policy

## Supported Scope

This repository implements the SkillSwap application using Node.js built-in modules (`node:http`, `node:sqlite`, `node:crypto`), a Vanilla ES6 SPA frontend, and SQLite persistence.

## Implemented Security Controls

- **Password Storage**: Passwords are salted with 16 random bytes and hashed using `crypto.scryptSync` (`N=16384`, 64-byte key) and verified using constant-time `crypto.timingSafeEqual`.
- **Session Tokens & Cookies**: Session tokens are signed with HMAC-SHA256 (`SKILLSWAP_SECRET`) and stored in `HttpOnly; SameSite=Lax` cookies (with `Secure` enabled automatically in production or over HTTPS).
- **Production Secret Guard**: Startup throws an error if `NODE_ENV=production` is set while using the default development `SKILLSWAP_SECRET`.
- **Rate Limiting**: Login and registration endpoints are protected by a per-IP fixed-window rate limiter (`429 Too Many Requests` with `Retry-After`).
- **HTTP Security Headers**: Responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and a strict `Content-Security-Policy` (`script-src 'self'`) on HTML responses.
- **SQL & XSS Safety**: All SQL queries use prepared statements with bound parameters; frontend templates escape untrusted strings via `esc()` before DOM insertion.
- **Static File Serving**: Paths are resolved and checked against `public/` root to prevent directory traversal.

## Reporting a Vulnerability

If you discover a security issue in this codebase:

1. Do **not** open a public GitHub issue containing exploit details.
2. Contact the repository maintainer privately (via GitHub Private Vulnerability Reporting or email configured in your profile).
3. Include steps to reproduce, affected endpoints or files, and potential impact so the issue can be verified and patched promptly.
