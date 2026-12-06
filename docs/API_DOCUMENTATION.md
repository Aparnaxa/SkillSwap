# SkillSwap REST API Documentation

Base URL (default): `http://127.0.0.1:3000/api`

## Authentication & Error Format

- **Authentication**: Requests authenticate via either an `HttpOnly` session cookie (`skillswap_token`, set automatically on `/api/auth/login` and `/api/auth/register`) or an `Authorization: Bearer <token>` header.
- **Error Envelope**: All API errors return structured JSON:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Human-readable explanation"
  }
}
```

Standard status codes: `400` (validation/domain error), `401` (unauthenticated), `403` (forbidden), `404` (not found), `409` (conflict/duplicate), `413` (payload > 1 MB), `429` (auth rate limit exceeded), `500` (internal error).

---

## Endpoints

### Health & Metadata
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Service health check (`status`, `env`, `timestamp`) |
| `GET` | `/api/meta` | No | Categories, levels, formats, avatar colors, and community stats |

### Authentication & Profiles
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/demo-users` | No | Returns seeded `@skillswap.demo` accounts for local testing |
| `POST` | `/api/auth/register` | No (Rate Limited) | Registers user (`name`, `email`, `password`), grants welcome credits, returns `{ user, token }` |
| `POST` | `/api/auth/login` | No (Rate Limited) | Authenticates (`email`, `password`), returns `{ user, token }` |
| `POST` | `/api/auth/logout` | No | Clears `skillswap_token` cookie (`Max-Age=0`) |
| `GET` | `/api/auth/me` | Optional | Returns `{ user, unreadCount, stats, offeredSkills, wantedSkills }` or `{ user: null }` |
| `PUT` | `/api/profile` | Yes | Updates authenticated user's profile fields |
| `GET` | `/api/users/:id` | No | Returns public member profile, skills, stats, and reviews |

### Skills & Learning Goals
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/skills` | No | Filters active skills (`q`, `category`, `level`, `format`, `maxCredits`, `userId`, `sort`) |
| `GET` | `/api/skills/:id` | No | Returns skill details, mentor info, and skill reviews |
| `POST` | `/api/skills` | Yes | Creates a new offered skill |
| `PUT` | `/api/skills/:id` | Yes (Owner) | Updates an existing skill |
| `DELETE` | `/api/skills/:id` | Yes (Owner) | Deletes skill or archives (`is_active=0`) if referenced by historical swaps |
| `POST` | `/api/wanted-skills` | Yes | Adds a skill the user wants to learn |
| `DELETE` | `/api/wanted-skills/:id` | Yes (Owner) | Removes a wanted skill |

### Smart Matching
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/matches` | Yes | Scores and ranks matching skills & 2-way mutual swaps |

### Swaps, Messaging, Reviews & Credits
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/swaps` | Yes | Lists swaps (`role=all\|incoming\|outgoing`, `status=all\|pending\|accepted\|completed\|declined\|cancelled`) |
| `POST` | `/api/swaps` | Yes | Creates booking (`skillId`, `scheduledFor`, `format`, optional `offeredSkillId`, `note`) |
| `PATCH` | `/api/swaps/:id/status` | Yes (Participant) | Transitions status (`accepted`, `declined`, `cancelled`, `completed`) with atomic escrow handling |
| `GET` | `/api/swaps/:id/messages` | Yes (Participant) | Lists messages in swap thread and marks incoming messages read |
| `POST` | `/api/swaps/:id/messages` | Yes (Participant) | Sends a message (`{ body }`) in the swap thread |
| `POST` | `/api/swaps/:id/reviews` | Yes (Requester) | Submits 1–5 star rating and comment on a completed swap |
| `GET` | `/api/credits/transactions` | Yes | Returns user's credit ledger entries and current balance |
