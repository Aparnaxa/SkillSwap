# Contributing to SkillSwap

Thank you for your interest in contributing to SkillSwap!

## Development Prerequisites

- **Node.js `>=22.5.0`** (uses built-in `node:sqlite` and `node:test`; tested on Node `v26.13.1`)
- No third-party `npm install` packages are required.

## Local Setup

```bash
cp .env.example .env
node src/db/seed.js --reset
node --watch src/server.js
```

## Coding & Architecture Guidelines

- **Keep Dependencies Minimal**: Prefer Node.js standard library modules unless a dependency solves a clear, non-trivial problem.
- **Separation of Concerns**:
  - `src/routes/` handles HTTP parsing, auth extraction, and response serialization.
  - `src/utils/validators.js` owns input validation and ID parsing.
  - `src/services/` owns business logic and atomic SQLite transactions.
  - `public/js/` keeps API calls (`api.js`), state (`state.js`), UI utilities (`ui.js`), and view modules (`views/`) decoupled.
- **Security**: Escape all user-supplied text with `esc()` in frontend HTML templates; avoid inline `<script>` or `onclick` handlers so strict CSP (`script-src 'self'`) remains intact.

## Running Checks Before a Pull Request

```bash
node --test tests/*.test.js
```

On Windows PowerShell, you can verify JavaScript syntax across all files as well:

```powershell
Get-ChildItem -Recurse -Filter *.js -Path src,public,tests | ForEach-Object { node --check $_.FullName }
```

## Pull Request Process

1. Create a focused branch (`feat/...`, `fix/...`, `docs/...`).
2. Add or update automated tests in `tests/` for any behavioral change.
3. Ensure all tests pass and `data/*.db` files are not committed.
