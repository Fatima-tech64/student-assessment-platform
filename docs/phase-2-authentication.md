# Phase 2 — Authentication, sessions and RBAC

Status: **Complete as an API foundation and integrated login flow**  
Date: 02 Dec 2026

## 1. What was delivered

### Backend
- `User`, `Session`, `AuthChallenge` and `PasswordResetToken` MongoDB models.
- Bcrypt password hashing at cost 12.
- Server-side sessions stored in MongoDB.
- Random session token in an HttpOnly, SameSite=Lax cookie; only a SHA-256 token hash is stored.
- Absolute session expiry and idle timeout.
- Session rotation on login, MFA setup and password change.
- Logout and per-session revocation endpoints.
- Account status checks on login and on every authenticated request.
- Admin TOTP MFA:
  - first-login enrolment with QR code and manual secret;
  - encrypted secret storage using AES-256-GCM;
  - 6-digit verification with a small clock window.
- Login failure tracking and 15-minute lockout after 5 failed attempts.
- Generic unknown-email responses and dummy password checks to reduce account enumeration.
- Password reset:
  - generic request response;
  - random 32-byte token;
  - hashed at rest;
  - single-use and time-limited;
  - all sessions revoked after reset.
- Password change endpoint that revokes all sessions and issues a rotated session.
- `requireAuth`, `requireRole` and `assertOwnership` authorization primitives.
- Request IDs and standard error envelopes on all auth failures.
- Rate limiting on login, MFA and password reset endpoints.

### Frontend
- Real API-backed sign-in through `src/lib/api.js`.
- Session restoration through `GET /auth/me` on page load.
- Loading screen while the session is being restored.
- Admin MFA setup and verification UI inside the existing sign-in card.
- Password reset form when a `resetToken` is present.
- Forgot-password request integrated with the API.
- Real logout revoking the server session.
- Local demo fallback in `auto` mode when the API is unavailable.
- Production mode can disable the fallback with `VITE_AUTH_MODE=api`.

### Development support
- `npm run dev:demo` starts an in-memory MongoDB, seeds demo data and runs both apps.
- `npm run seed:api` seeds the Sunrise Institute institute and demo users against MongoDB.
- Docker Compose configuration for MongoDB.
- 17 API tests pass, including real MongoDB integration, MFA setup, MFA verification, RBAC, lockout, reset, password change and session invalidation.

## 2. Login flows

### Student
```text
POST /auth/login
  → bcrypt verify
  → active account check
  → issue server session
  → HttpOnly cookie
  → React calls /auth/me
  → /student
```

### Admin without MFA
```text
POST /auth/login
  → password verified
  → account has no MFA
  → setup challenge cookie
  → QR + secret returned
  → POST /auth/mfa/setup/verify
  → MFA enabled
  → session issued
```

### Admin with MFA
```text
POST /auth/login
  → password verified
  → MFA challenge cookie
  → POST /auth/mfa/verify
  → TOTP verified
  → challenge consumed
  → session issued
```

### Demo mode
```text
DEMO_MODE=true
  → admin password verified
  → MFA bypassed with an explicit response flag
  → session issued
```

`DEMO_MODE` is blocked in production.

## 3. Cookie and session decisions

| Item | Decision |
|---|---|
| Cookie name | `sunrise_session` by default, configurable |
| Cookie flags | HttpOnly, SameSite=Lax, Secure in production |
| Storage | Random token in cookie; SHA-256 hash in MongoDB |
| Absolute TTL | 480 minutes default |
| Idle TTL | 60 minutes default |
| Rotation | New token on login, MFA setup, password change |
| Revocation | Logout, password reset, account deactivation, session management |
| Multi-session | Allowed; each session can be revoked independently |

## 4. Security controls

- Generic invalid-credentials message.
- Dummy bcrypt comparison for unknown users.
- 5 failed attempts → 15-minute account lock.
- No password hash or MFA secret in API responses.
- Admin MFA secret encrypted at rest.
- Development-only MFA key rejected in production.
- Password reset token hashed and single-use.
- All existing sessions revoked on password change/reset.
- Deactivated accounts lose access on the next request.
- No student can access another student's session or record through the auth API.

## 5. API endpoints added

```text
POST   /api/v1/auth/login
POST   /api/v1/auth/mfa/verify
POST   /api/v1/auth/mfa/setup/verify
POST   /api/v1/auth/logout
GET    /api/v1/auth/me
GET    /api/v1/auth/sessions
DELETE /api/v1/auth/sessions/:sessionId
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/reset-password
PATCH  /api/v1/auth/password
```

## 6. Environment variables

```text
DEMO_MODE=true|false
SESSION_COOKIE_NAME=sunrise_session
SESSION_TTL_MINUTES=480
SESSION_IDLE_MINUTES=60
PASSWORD_RESET_TTL_MINUTES=30
MFA_CHALLENGE_TTL_MINUTES=10
MFA_ENCRYPTION_KEY=<64 hex characters>
MFA_ISSUER=Sunrise CyberSec Assessment
```

Production requirements:
- `DEMO_MODE=false`
- unique `MFA_ENCRYPTION_KEY`
- `VITE_AUTH_MODE=api`
- HTTPS so Secure cookies are sent

## 7. Frontend auth modes

| Mode | Behaviour |
|---|---|
| `api` | Always use the server. No demo fallback. Recommended for production. |
| `auto` | Try the server; if it is unreachable, restore a local demo session. Development default. |
| `demo` | Always use local demo data. Useful for UI-only work. |

## 8. Verification

- `npm run test:api` — **17/17 passing**
- Real API UI flow verified:
  - Student login → session cookie → `/student`
  - Admin login → MFA setup QR → TOTP verify → `/admin`
  - Logout → next admin login requires TOTP
  - Wrong TOTP shows a clear error
  - Forgot password → reset link → reset form → new password login
- `npm run build` passes.
- No unexpected console errors in the real API flow.
- No password hash or MFA secret returned in API responses.

## 9. Deferred to later phases

- CSRF token layer (Phase 12).
- Production email delivery for reset links (Phase 11).
- MFA reset/recovery workflow for a lost authenticator.
- Session-management UI for end users (API exists).
- Admin student/batch management UI wiring (Phase 3/4 APIs are complete; screens still use demo state).
- Object-level ownership checks on assessment resources (Phase 6–7).
- MFA rate-limit tuning and alerting (Phase 12).

## 10. Next phase

Phase 3–8 backends are complete. See
[`phase-3-4-academic-question-bank.md`](phase-3-4-academic-question-bank.md),
[`phase-5-6-tests-assignments.md`](phase-5-6-tests-assignments.md) and
[`phase-7-8-attempts-integrity.md`](phase-7-8-attempts-integrity.md).

Phase 9 — Scoring, results and release:

- server-side marking from the frozen attempt snapshot and negative-marking policy;
- short-answer review queue with marks and feedback;
- transactional score finalisation and `Evaluated` status;
- release policies and student result APIs;
- answer keys only after release permits review;
- continued UI wiring for the Admin and Student screens, including the attempt runner and integrity review queue.
