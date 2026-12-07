# Project build flow — UI prototype to production platform

Source scope: `Online_Student_Assessment_Platform_Client_Scope_Automora.pdf`

This document is the working build sequence for turning the current React UI prototype into the production MERN
platform. It is ordered by dependency, not by screen count: each phase produces a stable foundation for the next one.

## Implementation progress

| Phase | Status |
|---|---|
| Phase 0 — scope freeze and simplified UX | Complete for prototype sign-off; client sign-off pending |
| Phase 1 — foundation and API skeleton | Complete: Express API, MongoDB, health/readiness, institute endpoint, seed, logging, errors, API client, proxy, tests and CI |
| Phase 2 — authentication, sessions and RBAC | Complete: bcrypt, server sessions, admin TOTP MFA, lockout, reset tokens, RBAC middleware, React login/MFA/reset UI and 17 auth API tests |
| Phase 3 — academic structure | Complete: Course/Subject/Topic/Level/Batch/StudentProfile models, admin CRUD, student filters, CSV import/export, deactivation with session revocation and batch rosters |
| Phase 4 — question bank | Complete: versioned questions, four question types, duplicate/archive, CSV import, filters and private media with Admin-only answer keys |
| Phase 5 — tests and snapshots | Complete: draft builder APIs, manual/random selection, publish gate, immutable snapshots, Admin preview, duplicate/archive and audit entries |
| Phase 6 — assignments and scheduling | Complete: per-student/batch assignments, server-time windows, extra attempts, extensions, reminders, student notifications, calendar and audit trail |
| Phase 7 — student attempt engine | Complete: locked attempts, server timers, validated autosave, resume, idempotent submit, expiry auto-submit and attempt history |
| Phase 8 — integrity and audit | Complete: append-only events, per-test thresholds, warn/auto-submit/after-exceed/flag policies, review queue and audit decisions |
| Phase 9 — scoring, results and release | Next |

## 1. Current baseline

### Already built (UI prototype)

- All 16 client-listed Admin and Student screens are present.
- Role-based demo login, route guards and a persistent browser session.
- Admin student/batch management, question bank, five-step test builder, assignments, reports, leaderboard, security
  and settings screens.
- Student dashboard, instructions, timed attempt, submission, released result, result history, leaderboard and help.
- Attempt timer, question palette, autosave indicator, tab/clipboard/context-menu signals and submit confirmation.
- Client-side CSV export, print layouts, eight Mermaid diagrams and the implementation blueprint.
- Responsive layouts, student-facing help centre and a simplified three-step test flow.

### Not production-ready

- Admin Students, Batches and Question Bank screens still use demo state instead of the completed APIs.
- No server-authoritative timer, immutable attempt snapshot, autosave persistence or idempotent submission.
- Per-test integrity limits are configured in the admin UI but are not applied by the attempt runner.
- Fullscreen is not requested or detected; tab/clipboard events are client-side only.
- Published tests are not wired to the student dashboard.
- Attempt results are not wired to reports, result history or leaderboards.
- Test definitions and assignments exist in the API, but their Admin and Student screens still use demo state.
- The attempt and integrity APIs are complete, but the runner and security screens still use browser-simulated state.
- Analytics capture, scoring and PDF generation are not implemented.
- PDF is browser print; exports are CSV only.

## 2. Target architecture

```text
React SPA
   │ HTTPS / JSON
   ▼
Node.js + Express API
   ├── Auth & RBAC middleware
   ├── Academic structure service
   ├── Question bank service
   ├── Test & assignment service
   ├── Attempt engine (timer, autosave, submission)
   ├── Scoring & result service
   ├── Integrity & audit service
   └── Reports & export service
   │
   ├── MongoDB (primary data store)
   ├── Redis + queue (exports, imports, notifications)
   ├── Private object storage (question media, generated reports)
   ├── Email provider (reset links, result release, notices)
   └── Observability (logs, metrics, alerts, audit trail)
```

Environments: **local → development → staging/UAT → production**. Never use production data in development.

## 3. Dependency-ordered build sequence

```mermaid
flowchart TD
  P0[0. Scope freeze and UX sign-off] --> P1[1. Foundation and API skeleton]
  P1 --> P2[2. Authentication and RBAC]
  P2 --> P3[3. Academic structure]
  P3 --> P4[4. Question bank]
  P4 --> P5[5. Tests and snapshots]
  P5 --> P6[6. Assignments and scheduling]
  P6 --> P7[7. Student attempt engine]
  P7 --> P8[8. Integrity and audit]
  P8 --> P9[9. Scoring and results]
  P9 --> P10[10. Reports and leaderboard]
  P10 --> P11[11. Imports, uploads, notifications]
  P11 --> P12[12. Security hardening and QA]
  P12 --> P13[13. UAT, load test and launch]
  P13 --> P14[14. Post-launch operations]
```

### Phase 0 — Scope freeze and simplified UX

**Goal:** stop adding screens and agree on the minimum usable product.

Tasks:
- Lock roles to **Admin** and **Student** only.
- Lock the student journey to three steps: **Instructions → Attempt → Result**.
- Lock admin navigation to nine areas: Dashboard, Students, Batches, Question Bank, Tests, Assignments, Reports,
  Leaderboard, Security/Settings.
- Remove or defer nonessential dashboard widgets from the first production release.
- Confirm the per-test integrity policy fields: fullscreen limit, tab limit, action on reaching/exceeding, warning.
- Freeze report formats and print layouts.
- Produce a clickable UAT script for the admin publish → student attempt → result release journey.

Exit criteria:
- Screen inventory signed off.
- No unresolved navigation or flow questions.
- UAT scenarios written.

### Phase 1 — Foundation and API skeleton

Tasks:
- Create `apps/web` and `apps/api` (or `client/` and `server/`) with shared linting and formatting.
- Set up environment files, secrets policy and configuration validation.
- Set up MongoDB connection, migrations/seed scripts and indexes.
- Add API structure: routers, controllers, services, repositories, validation schemas, error envelope.
- Add request IDs, structured logging, health endpoint and graceful shutdown.
- Add CI: install, lint, unit tests, build, dependency audit.
- Add a shared API client in React and environment-based base URL.
- Add staging and production deployment configuration.

Exit criteria:
- One real endpoint reads/writes MongoDB.
- Web app consumes it with loading/error states.
- CI is green from a clean checkout.

### Phase 2 — Authentication, sessions and RBAC

Tasks:
- Admin and Student login using server sessions in Secure/HttpOnly/SameSite cookies.
- Argon2id or bcrypt password hashing with unique salts.
- Admin TOTP MFA enrolment and verification.
- Password reset tokens: random, single-use, short-lived, hashed at rest.
- Login throttling, progressive delays and temporary lockouts.
- Session rotation after login, idle timeout, absolute lifetime and logout revocation.
- Account status checks: active, inactive, suspended.
- Deny-by-default RBAC middleware and centralised authorisation helpers.
- Student ownership checks for assignments, attempts, results and reports.
- Replace the demo `localStorage` session with `/api/auth/me` and server logout.
- Remove demo prefilled credentials from production builds.

Exit criteria:
- Admin cannot access Student-only resources and vice versa.
- A student cannot access another student's records by changing an ID.
- Password reset and MFA flows pass security tests.
- Session revocation works after deactivation and password change.

### Phase 3 — Academic structure

Status: **backend complete**. The Admin Students and Batches screens still read demo state; wiring them is the next UI
integration step.

Tasks:
- Models: `Institute`, `Course`, `Subject`, `Topic`, `Level`, `Batch`, `StudentProfile` (one active batch per student;
  no separate `Enrollment` model).
- Admin APIs for course/subject/topic/level/batch CRUD, student CRUD, roster assignment and account status.
- Student list filters: batch, course, status, search, pagination.
- CSV import template and parser with row-level validation, duplicate detection and an import summary.
- Deactivation workflow with active-session revocation.
- Academic year and institute profile.

Exit criteria:
- [x] Students and batches are fully database-backed.
- [x] Import produces a validated report and does not partially write bad rows.
- [ ] Test builder can read the live student and batch lists. (Selectors are API-ready; builder UI wiring remains.)

### Phase 4 — Question bank

Status: **backend complete**. The Admin Question Bank screen still reads demo state; wiring it is the next UI integration
step.

Tasks:
- Question schema with course, subject, topic, level/difficulty, type, marks, negative marks, explanation, tags,
  status and version.
- Question types: single choice, multiple select, true/false, short answer.
- Private media upload with extension/MIME/signature checks, size limits and authorised download URLs.
- Add, edit, duplicate, archive and restore questions.
- Immutable question versions; edits create a new version and do not alter snapshots.
- CSV/Excel import with validation and error feedback.
- Search, filters, pagination and answer-key access restricted to Admin.
- Answer keys never included in student-facing API responses.

Exit criteria:
- [x] Question edits never change a previously published test snapshot. (Immutable `QuestionVersion` snapshots.)
- [x] Student API responses contain no correct answers or explanations.
- [x] Media cannot be fetched without authorisation.

### Phase 5 — Tests and snapshots

Status: **backend complete**. Admin Tests, Test Builder and Test Detail still render demo state.

Tasks:
- Test model and builder APIs: basics, questions, rules, assignment, publish.
- Manual and random question selection from filtered categories.
- Publish gate validation.
- Server-side snapshot generated on publish (question order, option order, marks, rules).
- Publish, unpublish, duplicate and archive with audit entries.
- Preview endpoint or preview data route restricted to Admin.
- Navigation policy and shuffle settings stored on the snapshot.
- Test detail with question snapshot and version references.

Exit criteria:
- [x] A published test is immutable for existing attempts. (Assignments pin a `TestVersion` id.)
- [x] Random selection is reproducible for an attempt. (Resolved at publish with a stored seed.)
- [x] Publishing creates an auditable version and schedule. (Assignments carry the published version and window.)

### Phase 6 — Assignments and scheduling

Status: **backend complete**. Admin Assignments and the student dashboard still render demo state.

Tasks:
- Assignment model linking test, student/batch, window, due date, attempt limit, late policy and release policy.
- APIs to assign to a student, selected students or a batch.
- Status computation from server time: Not Started, In Progress, Submitted, Auto-Submitted, Expired, Evaluated.
- Extra attempt and time extension actions with reason, actor and audit entry.
- Student dashboard reads only live assignments for the authenticated student.
- Calendar/schedule endpoints and admin filters.
- Reminder notifications.

Exit criteria:
- [x] A newly published and assigned test appears on the correct student dashboard. (API; dashboard wiring pending.)
- [x] Extension changes are audited and visible to the student.
- [x] Expired assignments cannot be started after the allowed window. (`canStart=false`; enforced at attempt start in Phase 7.)

Attempt-derived statuses (`In Progress`, `Submitted`, `Auto-Submitted`) are now populated by the Phase 7 attempt engine;
`Evaluated` arrives with Phase 9 scoring.

### Phase 7 — Student attempt engine

Status: **backend complete**. The student runner and attempt history screens still use browser-simulated state.

Tasks:
- Start endpoint: validates assignment, window, attempt limit, account status and concurrent attempt lock.
- Create an immutable attempt with snapshot ID, server start/end time, allowed attempts and policy.
- Answer-save endpoint with validation, idempotency and ownership checks.
- Autosave on change plus periodic sync; resume endpoint returns the latest saved answers.
- Server-authoritative countdown; timer continues after refresh or reconnect.
- Navigation policy enforcement and per-attempt question/option order.
- Submit endpoint: state-machine guard, idempotency key and atomic finalisation.
- Auto-submit on expiry with the latest saved answers.
- Attempt history and status endpoints.
- Browser UI states: saving, saved, reconnecting, expired.

Exit criteria:
- [x] Client clock changes do not affect remaining time.
- [x] Refresh/reconnect restores the latest server-saved answers.
- [x] Duplicate submit requests cannot create duplicate results.
- [x] A student cannot open an unassigned or already-submitted attempt by changing the URL.
- [x] Concurrent starts are locked to one in-progress attempt.

### Phase 8 — Integrity and audit

Status: **backend complete**. The attempt runner, security review and event timeline screens still use demo state.

Tasks:
- Append-only integrity event model: attempt ID, student ID, event type, timestamp, policy action, metadata.
- Detect and log fullscreen exit, visibility change, focus loss, copy/paste, context menu and supported shortcuts.
- Request fullscreen at attempt start where supported; detect exits.
- Apply separate per-test fullscreen and tab limits.
- Apply the configured action: warn, auto-submit on reach, auto-submit after exceed, or flag for review.
- Show the exact rule before the attempt and in the attempt header.
- Attempt lock to prevent concurrent sessions.
- Admin review queue with reviewer, reason, decision and audit entry.
- Policy changes apply only to new attempts.
- Do not claim prevention of second devices or OS-level cheating.

Exit criteria:
- [x] Integrity events are durable and visible in the admin timeline.
- [x] Threshold behaviour matches the configured policy in automated tests.
- [x] Flagged attempts require human review before any academic action. (Scoring is Phase 9; review state is enforced now.)

### Phase 9 — Scoring, results and release

Tasks:
- Server-side marking for objective questions; negative marking from the snapshot.
- Short-answer review queue with marks, reviewer and feedback.
- Transactional scoring and finalisation.
- Pass/fail, percentage, rank inputs and attempt summary.
- Release policy per test: immediate, after review, manual faculty release.
- Student result API returns only released data and permitted question review.
- Result history and released-score endpoints.
- Answer keys and explanations remain hidden until the release policy allows them.

Exit criteria:
- Browser-supplied marks or flags are never trusted.
- Results cannot be released before manual review is complete.
- A student sees only their own released results.

### Phase 10 — Reports, analytics and leaderboard

Tasks:
- Report queries with date, course, batch, test, level, student and status filters.
- Score distribution, average, pass rate, completion, topic performance and question-difficulty charts.
- Student-wise, test-wise, batch-wise and overall report views.
- Server-generated PDFs with branding, generation date, unique reference and access control.
- CSV/Excel exports with formula-injection protection and export audit logging.
- Leaderboard service with score, tie-breaker and release gate.
- Test-wise and batch-wise scopes; optional partial identifiers.
- Student leaderboard reads the same release/privacy settings.
- Queue heavy exports and cap bulk operations.

Exit criteria:
- Reports reflect live attempt data within an agreed refresh window.
- Exports respect permissions and are logged.
- Leaderboard is hidden until release and honours privacy settings.

### Phase 11 — Imports, uploads and notifications

Tasks:
- Production CSV/Excel import pipeline with validation preview, error rows and queued processing.
- Private object storage for question media and generated reports.
- Antivirus/malware scan hook for uploads where supported.
- Email templates: reset, assignment, reminder, result release, extension.
- Notification preferences and delivery logs.
- Failure/retry handling for queues and email.

Exit criteria:
- Import is idempotent and reports row-level outcomes.
- Uploaded files are private and served through short-lived authorised URLs.
- Email failures do not break assessment operations.

### Phase 12 — Security hardening and QA

Tasks:
- Implement PDF §8 controls: CSP, HSTS, CSRF, CORS allowlist, request size limits, input validation, output encoding,
  NoSQL/XSS/SSRF/path-traversal protections, rate limits and secure error handling.
- Secret management, least-privilege database users, private MongoDB and encrypted backups.
- Centralised logs, audit retention, alerts and incident-response runbook.
- SAST, SCA, secret scanning, SBOM and dependency pinning in CI.
- Automated tests: unit, API integration, state-transition, authorisation, E2E and load/concurrency.
- Browser/device matrix.
- Authenticated penetration test mapped to ASVS and API Top 10.

Exit criteria:
- No unresolved critical/high findings.
- Authorisation tests cover every role and object boundary.
- Load test meets the agreed concurrent-student target.
- Backup restore has been tested.

### Phase 13 — UAT, launch and training

Tasks:
- Run the client UAT script with Admin and Student accounts.
- Verify publish → assign → attempt → submit → review → release end to end.
- Train faculty/admin users and publish a one-page student guide.
- Configure production domain, TLS, email, backups and monitoring.
- Run a controlled pilot with a small batch before full rollout.
- Prepare rollback and live-exam support procedure.

Exit criteria:
- Client sign-off on UAT.
- Production monitoring and on-call ownership agreed.
- Pilot completed without critical defects.

### Phase 14 — Post-launch

- Daily backup and restore checks.
- Weekly dependency/security review.
- Monthly access review and audit-log review.
- Performance and error-budget review after each assessment window.
- Quarterly restore and incident drills.
- Re-run penetration tests after major auth, API, exam-engine or permission changes.

## 4. Core data model

```text
Institution ─┬─ Course ─ Subject ─ Topic
             ├─ Batch ─ Enrollment ─ StudentProfile ─ User
             ├─ Question ─ QuestionVersion
             ├─ Test ─ TestVersion ─ TestSnapshot
             ├─ Assignment ─ Attempt ─ Answer
             ├─ IntegrityEvent
             ├─ Result ─ ResultAnswer
             ├─ ReportExport
             └─ AuditLog
```

Rules:
- A **TestVersion** is immutable after publish.
- An **Attempt** references a **TestSnapshot**, never the live test.
- **Answer** is unique per attempt and question and stores the latest accepted value.
- **Result** is created only after final submission and scoring.
- **IntegrityEvent** is append-only.
- **AuditLog** records actor, action, target, timestamp, result and request ID.

## 5. API groups

```text
/api/auth          login, logout, me, refresh, reset, MFA
/api/students      list, create, update, deactivate, import
/api/batches       list, create, update, roster
/api/questions     list, create, update, duplicate, archive, import, media
/api/tests         list, create, update, preview, publish, duplicate, archive
/api/assignments   list, create, update, extend, remind
/api/attempts      start, save-answer, resume, submit, events, status
/api/results       list, detail, release, review
/api/reports       summary, student, test, batch, export
/api/leaderboard   settings, view
/api/security      policies, review-queue, audit
/api/settings      institute, branding, access
```

Every endpoint:
- authenticates;
- authorises by role **and** object ownership;
- validates input with an allowlisted schema;
- returns only the fields required by the current screen;
- writes an audit entry for sensitive actions.

## 6. Simplified navigation for the first release

### Student

```text
Dashboard
  ├─ Next assessment
  ├─ Upcoming assessments
  └─ Recent results
Instructions
  └─ Start attempt
Attempt
  ├─ One question at a time
  ├─ Question palette (drawer)
  └─ Submit
Result
  ├─ Score summary
  ├─ Topic breakdown
  └─ Review answers (collapsed by default)
Results history
Leaderboard
Help
```

Design rules:
- One primary action per screen.
- The attempt screen shows only the question, timer, save state and navigation.
- The result screen uses one column and collapses question review by default.
- Integrity and attempt metadata are secondary, not competing with the score.
- No student-facing architecture or blueprint links.

### Admin

```text
Dashboard
Students / Batches
Question Bank
Tests
  ├─ List / kanban
  ├─ Create test (five guided steps)
  └─ Test detail
Assignments
Reports
Leaderboard
Security & Audit
Settings
```

Design rules:
- Five-step builder stays, but each step has one purpose.
- Destructive actions are confirmed.
- Security settings live with test rules, not on the dashboard.
- Reports open in a single export/report surface with scope switches.

## 7. Definition of done

A feature is **done** only when:

- the UI, API, database and permissions are implemented;
- server-side validation and authorisation exist;
- loading, empty, error and retry states are present;
- the action is logged where required;
- unit/integration tests cover the happy path and critical failures;
- responsive and keyboard/accessibility checks pass;
- the UAT script step is signed off;
- documentation and the audit/event contract are updated.

## 8. Suggested next sprint

1. Freeze the simplified student flow and sign off the test/result layouts.
2. Stand up the API skeleton, MongoDB schema and CI.
3. Implement auth, sessions, RBAC and ownership guards.
4. Replace the demo login and route guard with the real session.
5. Implement students, batches and question-bank APIs.
6. Start the test creation and publishing APIs with immutable snapshots.

Do not begin the attempt engine before the snapshot and assignment models are stable. Do not begin reporting before
submission and scoring are transactional.
