# Phase 0 — Scope freeze and simplified UX

Status: **Complete for prototype sign-off**  
Date: 02 Dec 2026  
Source: `Online_Student_Assessment_Platform_Client_Scope_Automora.pdf`

## 1. Decision summary

| Decision | Value |
|---|---|
| Roles | Admin and Student only. No Super Admin or Test Manager. |
| Release 1 student flow | Instructions → Attempt → Result. |
| Release 1 admin flow | Dashboard → Students/Batches → Question Bank → Tests → Assignments → Reports → Leaderboard → Security → Settings. |
| Primary device | Desktop/laptop for timed attempts; responsive read-only support on phone. |
| Assessment mode | Browser-based, one attempt at a time, server-timed. |
| Integrity approach | Layered signals with human review; no claim of cheating prevention. |
| Result release | Per-test policy: immediate, after review, or manual faculty release. |
| Leaderboard | Release-gated; score first, then configured tie-breaker. |
| File strategy | Private object storage in production; prototype uses affordances only. |
| Data strategy | MongoDB as source of truth; no production data in development. |

## 2. In scope for the first production release

### Admin
- Secure login with MFA.
- Student and batch CRUD, search, CSV import and account deactivation.
- Level-wise question bank with four question types, media, versioning and import.
- Test creation, preview, publish, unpublish, duplicate and archive.
- Assignment to a student, selected students or a batch.
- Extra attempt and time-extension actions with an audit reason.
- Integrity policy per test: fullscreen limit, tab limit, action and warning.
- Attempt monitoring, integrity review queue and audit log.
- Student, test, batch and overall reports; CSV and PDF export.
- Leaderboard visibility, privacy and tie-break settings.
- Institute settings and access summary.

### Student
- Secure login and account-status checks.
- Dashboard with the next assessment, queue and recent released results.
- Instructions and explicit acknowledgement before starting.
- One-question-at-a-time timed attempt with autosave, resume and question palette.
- Server-side scoring and released result.
- Result history, topic breakdown and optional answer review.
- Release-gated leaderboard.
- Student help centre with no backend architecture or project blueprint.

## 3. Out of scope for release 1

- Parent/guardian portal.
- Native mobile applications.
- AI proctoring, camera/screen recording or biometric identity.
- Second-device or external-notes prevention.
- Public API for third-party integrations.
- Payments, subscriptions or marketplace features.
- Multi-institute tenancy beyond the first institute profile.
- Offline assessment mode.
- Automatic misconduct decisions without human review.

## 4. Frozen navigation

### Student
```text
Dashboard
  Next assessment
  Upcoming queue
  Recent results
Instructions
Attempt
  Question
  Timer and save state
  Question palette
  Submit
Result
  Score and status
  Topic breakdown
  Review answers (collapsed)
Results history
Leaderboard
Help
```

Rules:
- One primary action per screen.
- The attempt screen must never show more than one question at a time.
- The attempt header contains only test name, timer, save state, integrity count, palette and fullscreen.
- The result page is one column; the answer review is collapsed until requested.
- Technical architecture, flowcharts, Mermaid diagrams and build roadmap are never shown to students.

### Admin
```text
Dashboard
Students / Batches
Question Bank
Tests
  List / kanban
  Five-step builder
  Test detail
Assignments
Reports
Leaderboard
Security & Audit
Settings
```

Rules:
- Security and integrity controls live under test rules, not on the dashboard.
- Destructive actions require confirmation.
- Reports open from a single scoped surface.
- The five-step builder remains: Basics → Questions → Rules & security → Assign → Review & publish.

## 5. Integrity policy defaults

- Default fullscreen limit: 1 exit.
- Default tab/window limit: 2 changes.
- Default action: warn first, then auto-submit after exceeding both limits.
- Admin can choose: warn only, auto-submit on reaching the limit, or auto-submit after exceeding the limit.
- Policies apply only to new attempts after saving.
- Every signal is timestamped and reviewed by a human.
- The student-facing rule must state the exact limits before the attempt begins.

## 6. UI simplification completed in the prototype

- Instructions page: four rules, one integrity note, one summary rail and one help card.
- Attempt screen: removed the extra banner, duplicate clock, large integrity panel, help box and footer.
- Result page: removed the four-card stat strip and right sidebar; review answers is collapsed.
- Results history: removed the chart and topic panel; kept three summary cards and the released-results list.
- Mobile attempt: palette opens as a drawer with the submit action inside.

## 7. UAT scenarios

| # | Scenario | Expected result |
|---|---|---|
| 1 | Admin logs in without MFA | Access denied; MFA required. |
| 2 | Student logs in and opens dashboard | Only own live assignments and released results visible. |
| 3 | Admin creates and publishes a test | Test appears in assignment and on the correct student dashboard. |
| 4 | Student starts the test | Server timer starts; fullscreen requested; rules acknowledged. |
| 5 | Student refreshes mid-attempt | Latest server-saved answers and remaining time restored. |
| 6 | Student loses connection briefly | Reconnect resumes the same attempt without adding time. |
| 7 | Student reaches the tab limit | Configured warning or auto-submit action is applied and logged. |
| 8 | Student submits | Submission is idempotent; no duplicate result. |
| 9 | Faculty reviews a short answer | Marks and feedback are saved with reviewer identity. |
| 10 | Faculty releases the result | Student sees only released result and permitted review. |
| 11 | Student tries another student's result URL | Access denied. |
| 12 | Admin exports a report | Export respects filters and permissions; export is audited. |
| 13 | Leaderboard before release | Hidden from students. |
| 14 | Leaderboard after release with privacy on | Only permitted identifiers are shown. |
| 15 | Student opens help | No API keys, architecture, diagrams or blueprint links. |

## 8. Sign-off checklist

- [x] Two roles only.
- [x] Student journey reduced to instructions → attempt → result.
- [x] Admin navigation frozen to nine areas.
- [x] Test and result screens simplified.
- [x] Integrity policy fields and defaults agreed.
- [x] Release-1 in-scope and out-of-scope lists agreed.
- [x] UAT scenarios written.
- [ ] Client sign-off on the final visual prototype.
- [ ] Sign-off on the release-1 commercial scope and schedule.

## 9. Next phase

Proceed to **Phase 1 — Foundation and API skeleton**:

- server and database foundation;
- environment validation;
- health and readiness endpoints;
- one MongoDB-backed read endpoint;
- request IDs, structured errors and logging;
- CORS, rate limiting and graceful shutdown;
- React API client and Vite proxy;
- CI, seed script and Docker development database.

See `project-build-flow.md` for the complete sequence.
