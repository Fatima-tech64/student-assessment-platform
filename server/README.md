# Sunrise CyberSec Assessment API

Express + MongoDB API for the Sunrise CyberSec assessment platform. The build includes the foundation, authentication /
session / RBAC layer, academic structure, question bank, versioned tests, assignments/scheduling and the
server-authoritative attempt and integrity engine.

## Requirements

- Node.js 20+
- MongoDB 7 locally, or Docker
- Root dependencies installed once (`npm install` at the repository root)

## Quick start

### Option A — no local MongoDB (demo)

Starts an in-memory MongoDB, seeds the institute, academic structure, demo users, demo questions, a published demo test
and a live student assignment, then runs the API.

```bash
npm run dev:demo
```

The web app runs at `http://127.0.0.1:5173` and the API at `http://127.0.0.1:4000`.

### Option B — local MongoDB or Docker

```bash
cp server/.env.example server/.env
docker compose up -d mongodb
npm run seed:api
npm run dev:all
```

If MongoDB is installed locally, start it and keep the default `MONGODB_URI` in `server/.env`.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `priya.nair@sunrisecybersec.in` | `Sunrise@2026` |
| Student | `aarav.mehta@student.sunrisecybersec.in` | `Sunrise@2026` |

`DEMO_MODE=true` (development default in `.env.example`) bypasses admin MFA so the seeded admin can sign in for a demo.
With `DEMO_MODE=false`, the first admin login starts the real TOTP setup flow.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev:all` | Start API and web app together |
| `npm run dev:demo` | Start an in-memory MongoDB, API and web app |
| `npm run dev:api` | Start only the API with Node watch mode |
| `npm run dev:api:memory` | Start the API with an in-memory MongoDB |
| `npm run dev:web` | Start only the Vite web app |
| `npm run seed:api` | Upsert the Sunrise Institute, demo users, academic data, questions, demo test and assignment |
| `npm run test:api` | Run API tests, including MongoDB integration tests |

## Authentication flow

```text
POST /auth/login
  ├─ Student ──────────────► HttpOnly session cookie
  └─ Admin
       ├─ DEMO_MODE=true ───► session cookie (development only)
       ├─ MFA enrolled ─────► MFA challenge cookie
       └─ MFA not enrolled ─► setup challenge + QR/secret
                                  │
                                  ▼
                       POST /auth/mfa/verify
                       POST /auth/mfa/setup/verify
                                  │
                                  ▼
                          HttpOnly session cookie
```

- Passwords are hashed with bcrypt cost 12.
- TOTP secrets are encrypted at rest with AES-256-GCM using `MFA_ENCRYPTION_KEY`.
- Sessions are server-side records; only a random token is stored in the HttpOnly cookie.
- Session tokens are hashed at rest.
- Idle timeout and absolute expiry are enforced server-side.
- Login failures trigger progressive lockout after 5 attempts.
- Password reset tokens are random, single-use, hashed and short-lived.
- Password changes and resets revoke all existing sessions.
- Account deactivation invalidates active sessions on the next request.
- `DEMO_MODE` cannot be enabled in production and the development MFA key is rejected in production.

## Endpoints

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/` | Public | Service metadata |
| GET | `/api/v1` | Public | API version metadata |
| GET | `/api/v1/health` | Public | Liveness, uptime and database state |
| GET | `/api/v1/ready` | Public | Readiness; 503 when MongoDB is disconnected |
| GET | `/api/v1/institute` | Public | Active institute profile |
| POST | `/api/v1/auth/login` | Public | Password sign-in; may return MFA challenge/setup |
| POST | `/api/v1/auth/mfa/verify` | MFA cookie | Verify an existing admin TOTP code |
| POST | `/api/v1/auth/mfa/setup/verify` | Setup cookie | Enable MFA with the first valid TOTP code |
| POST | `/api/v1/auth/logout` | Cookie | Revoke the current session |
| GET | `/api/v1/auth/me` | Session | Current user and session |
| GET | `/api/v1/auth/sessions` | Session | List active sessions for the current user |
| DELETE | `/api/v1/auth/sessions/:id` | Session | Revoke one of the current user's sessions |
| POST | `/api/v1/auth/forgot-password` | Public | Request a generic single-use reset token |
| POST | `/api/v1/auth/reset-password` | Public | Reset with a token; revokes sessions |
| PATCH | `/api/v1/auth/password` | Session | Change password; rotates the current session |

Admin-only routes are mounted under `/api/v1/admin` and require an Admin session. Student-only routes are mounted under
`/api/v1/student`.

### Academic structure

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/admin/academic/options` | Active courses, subjects, topics, levels and batches for form selectors |
| GET/POST | `/api/v1/admin/academic/courses` | List or create courses |
| PATCH | `/api/v1/admin/academic/courses/:id` | Update a course |
| GET/POST | `/api/v1/admin/academic/subjects` | List or create subjects (filter by `courseId`) |
| PATCH | `/api/v1/admin/academic/subjects/:id` | Update a subject |
| GET/POST | `/api/v1/admin/academic/topics` | List or create topics (filter by `subjectId`) |
| PATCH | `/api/v1/admin/academic/topics/:id` | Update a topic |
| GET/POST | `/api/v1/admin/academic/levels` | List or create difficulty levels |
| PATCH | `/api/v1/admin/academic/levels/:id` | Update a level |
| GET/POST | `/api/v1/admin/academic/batches` | List or create batches (filter by `courseId`) with student counts |
| PATCH | `/api/v1/admin/academic/batches/:id` | Update a batch |
| GET | `/api/v1/admin/academic/batches/:id/roster` | Batch detail plus assigned students |

### Students

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/admin/students` | Paginated students; filter by `q`, `status`, `courseId`, `batchId` |
| POST | `/api/v1/admin/students` | Create a student user and profile |
| GET | `/api/v1/admin/students/:id` | Student detail |
| PATCH | `/api/v1/admin/students/:id` | Update account and profile fields |
| POST | `/api/v1/admin/students/:id/deactivate` | Deactivate and revoke active sessions |
| POST | `/api/v1/admin/students/:id/reactivate` | Reactivate the account |
| POST | `/api/v1/admin/students/:id/revoke-sessions` | Revoke all sessions without changing status |
| POST | `/api/v1/admin/students/:id/reset-password` | Generate a single-use reset link (returns `devResetToken` outside production) |
| GET | `/api/v1/admin/students/import/template` | Download the CSV import template |
| POST | `/api/v1/admin/students/import` | Import CSV with row-level validation and an error summary |
| GET | `/api/v1/admin/students/export` | Export the student list as CSV with formula escaping |
| GET | `/api/v1/student/profile` | The signed-in student's own profile |

### Question bank

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/admin/questions` | Paginated questions with answer keys; filter by taxonomy, status, type and text |
| POST | `/api/v1/admin/questions` | Create a question and its version 1 snapshot |
| GET | `/api/v1/admin/questions/:id` | Question detail, answer key and media list |
| PATCH | `/api/v1/admin/questions/:id` | Edit a question; creates an immutable version |
| POST | `/api/v1/admin/questions/:id/duplicate` | Duplicate as a new draft |
| PATCH | `/api/v1/admin/questions/:id/status` | Publish, return to draft or archive |
| GET | `/api/v1/admin/questions/:id/versions` | Immutable version history with snapshots |
| GET | `/api/v1/admin/questions/import/template` | Download the question CSV template |
| POST | `/api/v1/admin/questions/import` | Import CSV with row-level validation |
| POST | `/api/v1/admin/questions/:id/media` | Upload a private PNG, JPEG or WebP image (5 MB default) |
| GET | `/api/v1/admin/questions/:id/media/:mediaId` | Authorised inline media download |
| DELETE | `/api/v1/admin/questions/:id/media/:mediaId` | Delete media from the record and disk |

Answer keys, explanations and media are only returned to authenticated Admins. Media files live outside the public web
root and are streamed after an ownership check. In non-production environments, the forgot-password and student reset
responses include `devResetToken`; production must replace this with the email delivery service in Phase 11.

### Tests and snapshots

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/admin/tests` | Paginated tests; filter by `q`, `status` and `courseId` |
| POST | `/api/v1/admin/tests` | Create a draft test with basics, rules and manual/random selection |
| GET | `/api/v1/admin/tests/:id` | Test detail with rules, selection, question summaries and version count |
| PATCH | `/api/v1/admin/tests/:id` | Edit a draft test |
| POST | `/api/v1/admin/tests/:id/publish` | Validate, resolve questions and create an immutable snapshot version |
| POST | `/api/v1/admin/tests/:id/unpublish` | Return a test to draft when it has no assignments |
| POST | `/api/v1/admin/tests/:id/duplicate` | Duplicate as a new draft |
| POST | `/api/v1/admin/tests/:id/archive` | Archive when no active assignments remain |
| GET | `/api/v1/admin/tests/:id/preview` | Admin-only preview with answer keys, from the published snapshot or draft |
| GET | `/api/v1/admin/tests/:id/versions` | Immutable published versions and snapshots |

Publishing resolves manual selections or random pools into a fixed question list, applies question/option shuffling
with a stored seed, and records the snapshot, marks, pass mark and rules. Published tests cannot be edited; existing
snapshots never change when a question is edited later.

### Assignments and scheduling

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/admin/assignments` | Filter by `q`, `testId`, `studentId`, `batchId`, `phase`, `status` and date range |
| POST | `/api/v1/admin/assignments` | Assign to one student, selected students or a batch |
| GET | `/api/v1/admin/assignments/:id` | Assignment detail and adjustment history |
| POST | `/api/v1/admin/assignments/:id/extra-attempt` | Add attempts with a required reason and audit entry |
| POST | `/api/v1/admin/assignments/:id/extend` | Extend the window with a required reason and optional notification |
| POST | `/api/v1/admin/assignments/:id/cancel` | Cancel the assignment with a reason |
| POST | `/api/v1/admin/assignments/:id/remind` | Create a deduplicated student reminder notification |
| GET | `/api/v1/admin/assignments/calendar` | Calendar events for a date range |
| GET | `/api/v1/admin/audit` | Audit entries by entity, action and limit |
| GET | `/api/v1/student/assignments` | The signed-in student's own assignments; filter `scope=open\|upcoming\|past\|all` |
| GET | `/api/v1/student/assignments/:id` | Own assignment instructions and policy; never includes questions or answer keys |
| GET | `/api/v1/student/notifications` | Own notifications; `unread=true` filter |
| PATCH | `/api/v1/student/notifications/:id/read` | Mark one notification as read |
| PATCH | `/api/v1/student/notifications/read-all` | Mark all notifications as read |

Assignments are created per student, including when a batch target is used, so extra attempts and extensions apply to
the correct person. The server computes `phase` (`upcoming`, `open`, `closed`, `cancelled`), student `status` (`Not
Started`, `In Progress`, `Submitted`, `Auto-Submitted`, `Expired`, `Cancelled`), `canStart` and the effective attempt
allowance from server time. `Evaluated` arrives with scoring in Phase 9.

### Attempt engine

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/student/assignments/:id/start` | Validate the assignment, window and attempt limit, then start or resume a locked attempt |
| GET | `/api/v1/student/attempts` | Own attempt history, filterable by assignment, test and status |
| GET | `/api/v1/student/attempts/:id` | Resume an in-progress attempt or read a submitted attempt without answer keys |
| PATCH | `/api/v1/student/attempts/:id/answers` | Autosave answers and flags with validation and idempotency keys |
| POST | `/api/v1/student/attempts/:id/submit` | Submit once; duplicate submissions return the existing attempt |
| GET | `/api/v1/admin/attempts` | Admin attempt list with student, test and review filters |
| GET | `/api/v1/admin/attempts/:id` | Admin attempt detail and integrity events |

Attempts pin the published `TestVersion`, store server start/expiry timestamps, a frozen policy, per-attempt question
and option order, and the saved answers. Remaining time is always computed from the server clock. Expired attempts are
auto-submitted with the latest saved answers when they are read, when attempt lists load, and by a 60-second API sweep.

### Integrity and review

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/student/attempts/:id/integrity` | Append a fullscreen, tab, clipboard, focus or shortcut signal |
| GET | `/api/v1/admin/attempts/:id/integrity` | Admin integrity timeline with counts and policy actions |
| GET | `/api/v1/admin/integrity/review` | Flagged or auto-submitted attempts awaiting review |
| PATCH | `/api/v1/admin/attempts/:id/review` | Record `cleared` or `confirmed` with a required reason |

Per-test fullscreen and tab limits are applied against the attempt's frozen policy. `warn` records a warning,
`auto_submit` submits on reaching the limit, `auto_submit_after_exceed` submits only after it is exceeded, and `flag`
places the attempt in the review queue. Every signal is append-only with server and client timestamps; review decisions
are written to the audit log. Browser fullscreen requests and signal detection remain client responsibilities.

### Response contract

Success:

```json
{
  "data": {},
  "requestId": "uuid"
}
```

Error:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Email or password is incorrect.",
    "requestId": "uuid"
  }
}
```

`X-Request-Id` is always returned. Incoming `X-Request-Id` values are preserved for tracing.

## Structure

```text
server/
  src/
    config/env.js               validated environment configuration
    db/connect.js               MongoDB connection and state
    lib/                        logger, ApiError, crypto, password, validation, authz, CSV, pagination,
                                seeded random helpers
    middleware/                 request id, auth, 404, error handler
    models/                     User, Session, AuthChallenge, PasswordResetToken, Institute,
                                Course, Subject, Topic, Level, Batch, StudentProfile,
                                Question, QuestionVersion, MediaAsset, Test, TestVersion,
                                Assignment, Notification, AuditLog, Attempt, IntegrityEvent
    routes/                     auth, admin, student, health, institute, API index
    services/                   session, MFA, academic, student, question, test, assignment,
                                audit, attempt, demo seed
    app.js                      Express app
    index.js                    startup and graceful shutdown
    dev-memory.js               in-memory demo database + API
    seed.js                     demo academic structure, users, questions, test and assignment
  test/                         health, institute, auth/MFA/RBAC and academic/question tests
```

## Phase 2 exit criteria

- [x] Password hashing and never returning password hashes.
- [x] HttpOnly session cookies; random server-side session records.
- [x] Session rotation on login, MFA setup and password change.
- [x] Idle timeout, absolute expiry and logout revocation.
- [x] Account-status checks and session invalidation on deactivation.
- [x] Admin TOTP setup, verification and encrypted secret storage.
- [x] Login lockout after repeated failures.
- [x] Generic password recovery and single-use reset token flow.
- [x] Password change revokes all sessions.
- [x] Admin/Student role middleware and ownership guard.
- [x] React login integration with MFA setup/verification UI.
- [x] Local demo fallback when the API is offline in non-production modes.
- [x] 17 auth API tests, including real MongoDB integration, MFA and RBAC.
- [ ] CSRF token layer — scheduled with Phase 12 hardening.
- [ ] Production email delivery for reset links — scheduled with Phase 11.

## Phase 3 and 4 exit criteria

Academic structure (Phase 3):

- [x] Course → Subject → Topic, plus Level, Batch and StudentProfile models scoped to the institute.
- [x] Admin CRUD APIs for the full academic tree and batches, including active options for selectors.
- [x] Student CRUD, filters, pagination, profile fields and single active batch assignment.
- [x] CSV import with per-row validation, duplicate detection and an import summary.
- [x] CSV export with spreadsheet-formula escaping and a downloadable import template.
- [x] Deactivation, suspension and reactivation with active-session revocation.
- [x] Single-use reset-link generation for students and a student-owned profile endpoint.
- [x] Batch rosters with live student counts.

Question bank (Phase 4):

- [x] Question model with taxonomy, four question types, marks, negative marks, explanation, tags and status.
- [x] Immutable `QuestionVersion` snapshots created on creation, edit, duplicate and seeded data.
- [x] Private `MediaAsset` storage outside the web root with signature checks, size limits and authorised download.
- [x] Create, edit, duplicate, publish, return-to-draft and archive flows.
- [x] CSV import with row-level taxonomy and answer validation.
- [x] Search, filters and pagination; answer keys restricted to Admin routes.
- [x] 14 Phase 3/4 integration tests — 31 API tests in total at the end of Phase 4.

Still to wire: the Admin Students, Batches and Question Bank screens currently render demo state. The APIs above are
ready for them; connecting those screens is a UI integration step.

## Phase 5 and 6 exit criteria

Tests and snapshots (Phase 5):

- [x] Draft test model with basics, rules, manual selection and random selection pools.
- [x] Publish gate resolves questions, validates counts and blocks empty/impossible tests.
- [x] Immutable `TestVersion` snapshots with question content, option order, marks, rules and a stored seed.
- [x] Published test preview restricted to Admin, including answer keys and explanations.
- [x] Unpublish, duplicate and archive flows with audit entries.
- [x] Published snapshots are unaffected by later question edits.
- [x] Random selections resolve reproducibly and become fixed in the snapshot.

Assignments and scheduling (Phase 6):

- [x] Assignment model linking test, snapshot version, student, batch, window, due date, attempts and policies.
- [x] Assign to a student, selected students or a batch; batch assignment creates per-student records.
- [x] Server-time phase, student status and `canStart` computation; expired windows cannot be started.
- [x] Extra attempt and extension actions with required reasons, actor and audit entries.
- [x] Extensions are visible to the student; cancelled assignments disappear from the student view.
- [x] Student assignment and notification APIs expose no questions, answer keys or other students' records.
- [x] Admin filters, calendar events, reminders and a queryable audit trail.
- [x] 14 Phase 5/6 integration tests — 45 API tests in total at the end of Phase 6.

Attempt engine (Phase 7):

- [x] Start validates assignment ownership, window, account status, attempt limit and concurrent attempt lock.
- [x] Attempt stores the pinned snapshot, server start/expiry timestamps, frozen policy and per-attempt question/option order.
- [x] Answer autosave with question/option validation, ownership checks and idempotency keys.
- [x] Resume returns the latest server-saved answers; remaining time comes from the server clock.
- [x] Submit is idempotent and cannot create duplicate attempts; attempt limits update atomically.
- [x] Expired attempts auto-submit with the latest saved answers.
- [x] Attempt history and detail APIs expose no answer keys, explanations or other students' records.
- [x] Concurrent starts return the same locked in-progress attempt.

Integrity and audit (Phase 8):

- [x] Append-only `IntegrityEvent` records with type, group, server/client timestamps, metadata and policy action.
- [x] Fullscreen, visibility, focus, clipboard, context-menu and shortcut events are accepted while an attempt is in progress.
- [x] Separate per-test fullscreen and tab limits use the attempt's frozen policy.
- [x] `warn`, `auto_submit`, `auto_submit_after_exceed` and `flag` actions are applied.
- [x] Flagged and auto-submitted attempts enter the Admin review queue with counts and an event timeline.
- [x] Review decisions require a reviewer and reason, and are written to the audit log.
- [x] Policy changes affect only new attempts; existing attempt policies are frozen.
- [x] 13 Phase 7/8 integration tests — 58 API tests in total at the end of Phase 8.

The Admin Tests, Test Builder, Assignments, Student Dashboard and attempt/integrity screens still render demo state;
the new APIs are ready for that UI wiring. Phase 9 will add server-side scoring, result release and `Evaluated` status.

## Security notes

- `VITE_AUTH_MODE=api` in production disables the local demo fallback. `auto` is for local development only.
- `DEMO_MODE` is blocked in production.
- `MFA_ENCRYPTION_KEY` must be set to a unique 32-byte hex value in production.
- CSRF tokens are not implemented yet; SameSite=Lax, exact-origin CORS and JSON-only routes are baseline mitigations.
- MongoDB must be private and authenticated in non-development environments.
- Never commit `server/.env`.

### SMTP notifications

Level progression notifications use Nodemailer and are disabled gracefully when SMTP is incomplete. Add these values to `server/.env` (Mailtrap sandbox values work unchanged):

```dotenv
SMTP_HOST=
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
ADMIN_EMAIL=
SMTP_FROM=
APP_BASE_URL=http://127.0.0.1:5173
```

`ADMIN_EMAIL` receives completion review requests. `SMTP_FROM` is the sender. Credentials stay in the API process and
are never returned by any endpoint. A failed send is recorded on the progression request without changing the result,
approval, or student access record.

### Level progression

Progression levels are `Level` documents with a numeric `progressionOrder`. The first active progression level is the
student's implicit starting access until an administrator approves a later level. Tests/assessments bind to a level;
starting a test above the student's authorized progression level is rejected with `403`.

When a submitted assessment is scored and passes, the API creates at most one progression request per student and
completed level. The next level is selected dynamically from the configured `progressionOrder`, so adding Level 4, 5,
etc. requires no code changes.

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/student/progression` | Student | Current authorized level, completed levels, locked/pending levels and request history |
| GET | `/api/v1/admin/level-requests` | Admin | Paginated request queue with `status` and `q` filters |
| GET | `/api/v1/admin/level-requests/:id` | Admin | Student completion, assessment result and notification detail |
| POST | `/api/v1/admin/level-requests/:id/approve` | Admin | Verify completion and atomically grant the requested level |
| POST | `/api/v1/admin/level-requests/:id/reject` | Admin | Reject with a required reason; the next level stays locked |

Admin approval is idempotent-safe: only a `Pending` request can transition once. Completion is re-checked from the
server-scored `Result` at approval time. The student profile stores `authorizedLevel` and `completedLevels` history;
students have no API route that can modify either.

