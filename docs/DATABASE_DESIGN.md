# SkillSwap Database Design

SkillSwap uses **SQLite** via Node's built-in `node:sqlite` (`DatabaseSync`) with:
- `PRAGMA foreign_keys = ON` for referential integrity
- `PRAGMA journal_mode = WAL` for file-backed databases
- `PRAGMA busy_timeout = 5000`
- `BEGIN IMMEDIATE` transactions for atomic credit escrow, payout, and refund operations

Schema definitions live in [src/db/schema.js](../src/db/schema.js), and reproducible demo data lives in [src/db/seed.js](../src/db/seed.js).

## Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--o{ skills : "offers"
  users ||--o{ wanted_skills : "seeks"
  users ||--o{ swaps : "requests or provides"
  users ||--o{ messages : "sends"
  users ||--o{ reviews : "writes or receives"
  users ||--o{ credit_transactions : "owns"
  skills ||--o{ swaps : "target or offered skill"
  swaps ||--o{ messages : "contains"
  swaps ||--o| reviews : "reviewed once"
  swaps ||--o{ credit_transactions : "references"
```

## Tables & Constraints

### 1. `users`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `name` (`TEXT NOT NULL`)
- `email` (`TEXT NOT NULL UNIQUE COLLATE NOCASE`)
- `password_hash` (`TEXT NOT NULL`) — `scrypt:<salt>:<hex>`
- `bio`, `location`, `timezone`, `availability`, `avatar_color`
- `credits` (`INTEGER NOT NULL DEFAULT 5 CHECK (credits >= 0)`)
- `created_at` (`TEXT NOT NULL DEFAULT (datetime('now'))`)

### 2. `skills`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `user_id` (`INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
- `title`, `category`, `description`, `tags` (JSON array string)
- `level` (`CHECK (level IN ('Beginner', 'Intermediate', 'Advanced'))`)
- `format` (`CHECK (format IN ('Online', 'In-Person', 'Hybrid'))`)
- `duration_minutes` (`CHECK (duration_minutes >= 15 AND duration_minutes <= 240)`)
- `credits_cost` (`CHECK (credits_cost >= 1 AND credits_cost <= 10)`)
- `is_active` (`CHECK (is_active IN (0, 1))`) — soft-archived to `0` if deleted after having completed swaps

### 3. `wanted_skills`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `user_id` (`INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
- `title`, `category`, `target_level`, `notes`

### 4. `swaps`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `skill_id` (`INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE`)
- `requester_id` (`INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
- `provider_id` (`INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
- `offered_skill_id` (`INTEGER REFERENCES skills(id) ON DELETE SET NULL`) — present for 0-credit direct mutual swaps
- `credits_amount` (`INTEGER NOT NULL CHECK (credits_amount >= 0)`)
- `scheduled_for`, `format`, `note`
- `status` (`CHECK (status IN ('pending', 'accepted', 'completed', 'declined', 'cancelled'))`)

### 5. `messages`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `swap_id` (`INTEGER NOT NULL REFERENCES swaps(id) ON DELETE CASCADE`)
- `sender_id` (`INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
- `body` (`TEXT NOT NULL`)
- `is_read` (`INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1))`)

### 6. `reviews`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `swap_id` (`INTEGER NOT NULL UNIQUE REFERENCES swaps(id) ON DELETE CASCADE`) — enforces one review per completed swap
- `skill_id`, `reviewer_id`, `reviewee_id`
- `rating` (`INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5)`)
- `comment` (`TEXT NOT NULL DEFAULT ''`)

### 7. `credit_transactions`
- `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- `user_id` (`INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
- `swap_id` (`INTEGER REFERENCES swaps(id) ON DELETE SET NULL`)
- `amount` (`INTEGER NOT NULL`)
- `balance_after` (`INTEGER NOT NULL`)
- `type` (`CHECK (type IN ('welcome_bonus', 'escrow_hold', 'session_earned', 'refund'))`)
- `description` (`TEXT NOT NULL`)
