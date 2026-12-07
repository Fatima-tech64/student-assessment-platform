# Requirements analysis and traceability

Source: `Online_Student_Assessment_Platform_Client_Scope_Automora.pdf` (Automora Tech Solutions LLP, product requirements
document, developer discussion draft).

This document maps the client scope to the interactive prototype, records the scope decisions made for this delivery and
separates what is demonstrated in the browser from what the production MERN implementation must still provide.

For the dependency-ordered production build sequence, see [`project-build-flow.md`](project-build-flow.md).

## 1. Delivery scope

| Item | Decision |
| --- | --- |
| Front end | React 18 + Vite single-page app |
| Routing | `HashRouter` so the build runs from static hosting without server rewrites |
| Visual system | Odoo-style enterprise workspace with Automora navy/cream/lime branding |
| Data | Fixed demo data in `src/data/mockData.js`, plus in-memory edits for students, questions, tests and assignments |
| Session | Role-based demo login; session object persisted in `localStorage` |
| Backend | Out of scope for this delivery. Timers, autosave, scoring, submission, integrity events and exports are simulated |
| Documentation | Printable in-app blueprint, eight Mermaid diagrams, build roadmap, this analysis and a README |
| Print | Blueprint, released result, admin report and test detail are print-styled |

The prototype is intended for stakeholder review, UX sign-off and implementation planning. It is not a security
boundary and must not be used to conduct real assessments.

## 2. Roles and access model

The PDF permits exactly two roles: **Admin** and **Student**. No Super Admin, Test Manager or other role is introduced.

| Capability | Admin | Student |
| --- | --- | --- |
| Dashboard and activity | Yes | Own assigned tests and progress |
| Students, batches, CSV import/export | Yes | No |
| Question bank, versions, answer keys | Yes | No answer-key access in the attempt |
| Tests, builder, publish/archive, assignments | Yes | Assigned tests only |
| Integrity review and audit log | Yes | Own policy notices only |
| Reports, leaderboard configuration | Yes | Released own results and release-gated leaderboard |
| Institute settings and role descriptions | Yes | No |

In the prototype, `Protected` route wrappers redirect unauthenticated users and users with the wrong role, and navigation
is role-specific. The Phase 2 API now also enforces real server sessions and RBAC primitives. Assessment APIs and
object-level ownership checks for test/attempt resources will be added in later phases. Production must still deny by
default on every API request and return only the minimum fields for the current screen (PDF §8.4).

## 3. Screen coverage

### 3.1 Admin screens

| Client screen | Prototype route | Coverage |
| --- | --- | --- |
| Admin login / password reset | `/login` | Editorial landing sign-in with centered section navigation, interactive platform tour, prefilled demo credentials, administrator/student role switch and recovery copy |
| Dashboard & activity summary | `/admin` | KPIs, score trend, schedule, recent activity, integrity watchlist, quick actions |
| Student management | `/admin/students` | Search, batch/status/course filters, add drawer, CSV template + import validation flow, profile drawer, reset link, deactivate/reactivate, CSV export |
| Batch management | `/admin/batches` | Batch cards, capacity, averages, roster dialog, create batch |
| Question bank & level manager | `/admin/questions` | Course/topic/level/type/status filters, table, add/edit drawer, duplicate, archive, import template, export with key warning |
| Test list | `/admin/tests` | Kanban and table views, status chips, search, duplicate/archive, preview |
| Test builder & preview | `/admin/tests/new` | Five guided steps, question selection/random pick, rules, security thresholds, assignment, review, validation, preview |
| Test detail | `/admin/tests/:testId` | Overview, question snapshot, assignment list, integrity timeline, export, print |
| Assignment & schedule manager | `/admin/assignments` | Schedule calendar, status filter, extension/extra attempt dialog with reason and notify, bulk reminders |
| Reports, analytics & leaderboard | `/admin/reports` | Filters, score distribution/trend/topic/completion charts, student report drawer, CSV export, print |
| Leaderboard settings | `/admin/leaderboard` | Test/batch scope, release gate, tie-break rules, anonymised identifiers |
| Security events & audit logs | `/admin/security` | Threshold configuration, integrity review queue, audit log, security posture, exports |
| Settings, roles & policies | `/admin/settings` | Institute profile, assessment defaults, branding/notices, roles and access summary |
| Implementation blueprint | `/admin/blueprint` | Blueprint in the admin shell; printable |

### 3.2 Student screens

| Client screen | Prototype route | Coverage |
| --- | --- | --- |
| Student login / password reset | `/login` | Editorial landing sign-in with interactive platform tour, demo student role, prefilled credentials and role-aware CTAs |
| Dashboard / assigned tests | `/student` | AICTE-inspired shell, next assessment, filterable queue, snapshot stats, released results, study plan, readiness, leaderboard, notices |
| Test instructions & acknowledgement | `/student/instructions/:testId` | Three-step flow indicator, four concise rules, acknowledgement gate, compact test summary and help centre link |
| Fullscreen test-taking interface | `/student/attempt/:testId` | One question at a time, live timer, save state, integrity count, collapsible question palette, fullscreen/tab/clipboard signals, submit confirmation |
| Submission confirmation / permitted results | `/student/result/:testId` | Single-column result summary, topic breakdown, collapsed answer review, print layout |
| Attempt history / released score | `/student/results` | Released and pending results, attempt metadata |
| Leaderboard | `/student/leaderboard` | Release-gated ranking, own position, privacy note |
| Student help centre | `/student/help` | Searchable FAQs, topic filters, live-attempt guidance, assessment-desk contacts, accessibility and integrity explanations; no backend architecture, diagrams or build roadmap |

### 3.3 Supporting screens

- `/blueprint` — standalone printable project blueprint with all diagrams and delivery gates. Student navigation links to the help centre instead.
- `*` — branded not-found screen with role-aware return links (students never see a blueprint link).
- Empty states, validation messages, toasts, confirmation modals and command palette are shared across the app.

## 4. Functional traceability

Status key: **Live** = interactive with demo data; **Represented** = flow/UI present, operation simulated; **Blueprint**
= production control documented but not executable in this front-end prototype.

### 4.1 Students and batches (PDF §3.1)

| Requirement | Status | Implementation notes |
| --- | --- | --- |
| Create, edit, deactivate and search students | Live | Add/edit drawers update React state; deactivate revokes sessions in the demo copy; search and filters work |
| Profile fields: name, ID, email/mobile, batch, course, status | Live | Table and profile drawer show these fields |
| Create batches and assign students | Live | Batch cards and roster dialog; batch selection in student form |
| Bulk import from CSV/Excel | Represented | Template download, file picker and validation result; no parser is run |
| Reset passwords, force reset, never display passwords | Represented | Single-use reset link toast; no password field or stored password is shown |

### 4.2 Level-wise question bank (PDF §3.2)

| Requirement | Status | Implementation notes |
| --- | --- | --- |
| Categories by course, subject, topic and configurable level | Live | Filters and editor cover these dimensions |
| Single choice, multiple select, true/false, short answer | Live | Demo bank includes all four; editor supports them |
| Question text, media, options, key, marks, negative marks, explanation, tags, difficulty | Live | Editor fields and demo records cover the full set; media is represented by an upload affordance |
| Add, edit, duplicate, archive, search | Live | Drawer actions and filters update in-memory state |
| CSV/Excel import with validation feedback | Represented | Upload flow and row-error explanation; parsing/validation is not executed |
| Hide keys/explanations from student APIs until release | Live in UI / Blueprint for API | Student attempt never renders keys; result review shows them only after release. Production must enforce this server-side |
| Question version/history | Represented | Version labels and snapshot language are shown; immutable version records require the backend |

### 4.3 Test / exam builder (PDF §3.3)

| Requirement | Status | Implementation notes |
| --- | --- | --- |
| Course, subject, level, topics and question selection | Live | Step 1 and 2 with bank filters |
| Title, instructions, duration, marks, pass %, window, attempt limit, negative marking | Live | Step 1/4 fields and review summary |
| Manual and random selection | Live | Manual checkboxes and random-pick controls with counts |
| Question and option shuffling | Live | Step 3 toggles |
| Navigation policy: free, sequential, lock previous | Live | Step 3 selector; attempt UI honours the selected copy |
| Preview as a student | Live | Preview dialog from builder and test detail |
| Publish, unpublish, duplicate, archive | Live | Status changes in state, with confirmation |
| Fixed attempt snapshot after start | Blueprint / copy | Publishing and attempt screens state the rule; a real snapshot needs the API and database |
| Validation gate at publish | Live | Missing basics/questions/audience produce inline errors and block publishing |

### 4.4 Assignment and scheduling (PDF §3.4)

| Requirement | Status | Implementation notes |
| --- | --- | --- |
| Assign to individuals, selected students or a batch | Live | Step 4 and assignments screen |
| Availability window, due date, attempts, late policy | Live | Builder and assignment dialogs |
| Status: Not Started, In Progress, Submitted, Auto-Submitted, Expired, Evaluated | Live | Status chips and filters use this vocabulary |
| Extra attempt / time extension with reason and audit entry | Represented | Dialog records a reason and informs the student; audit persistence needs the backend |
| Schedule/calendar of upcoming, active and completed tests | Live | Weekly schedule and assignment calendar |

### 4.5 Admin experience (PDF §3.5)

- Plain-language labels, icon + text navigation, helpful empty states and inline explanations are used throughout.
- The builder follows **Basics → Questions → Rules & security → Assign → Review & publish**, with progress and validation.
- Sensible defaults are prefilled; destructive actions ask for confirmation; success/error feedback appears as toasts.
- The layout is responsive; advanced security settings sit in **Rules & security**, not on the main dashboard.

### 4.6 Student portal and attempt (PDF §4)

| Requirement | Status | Implementation notes |
| --- | --- | --- |
| Secure student login and account status | Live API foundation | Real bcrypt login, HttpOnly session, account-status checks and route guards; local demo fallback only in development |
| Dashboard with assigned tests, availability, status, released score, history | Live | AICTE-inspired shell with next assessment, filterable queue, snapshot stats, results, study plan, readiness, leaderboard and notices |
| Student help and support | Live (student-facing) | Searchable FAQ, topic filters, live-attempt guidance, assessment-desk contacts and accessibility notes; architecture, diagrams and roadmap are intentionally excluded |
| Rules, duration, count, marks, negative marking, anti-cheating policy before start | Live | Instructions page with explicit acknowledgement gate |
| Distraction-minimised, responsive, accessible attempt UI | Live | Focus layout, large targets, visible timer, question palette and status legend |
| Autosave as answers change and periodically | Represented | Autosave indicator and local answer state; server persistence is simulated |
| Recover latest saved answers after refresh/network loss | Represented | Copy and resume behaviour described; the demo keeps answers in memory only |
| Submission state per release settings | Live | Submit modal, auto-submit copy and released/pending result states |
| Prevent access to another student's records | UI guard + Blueprint | Route/session guards in the demo; object-level authorisation required in production |

### 4.7 Integrity and anti-cheating (PDF §5)

| Control | Prototype behaviour | Production requirement |
| --- | --- | --- |
| Fullscreen | Start attempt requests fullscreen; exit logs a policy event and shows a warning | Detect, timestamp and apply the configured policy server-side |
| Tab/window change | `visibilitychange` and blur events create integrity signals | Persist events with attempt context and thresholds |
| Copy/cut/paste | Clipboard actions are blocked in the attempt and logged | Server-side event recording; never the only control |
| Context menu/selection | Context menu and selection are suppressed in the attempt area | Deterrence only |
| Keyboard shortcuts | Documented as detectable where the browser permits | Do not claim OS-level blocking |
| Multiple sessions | Blueprint/attempt copy warns against concurrent attempts | Server-side attempt lock and session revocation |
| Timer | Visible countdown and auto-submit at zero | Server-authoritative start/end/duration and atomic finalisation |
| Event timeline | Warnings and events accumulate in the attempt | Append-only/tamper-evident audit trail |
| Auto-submit thresholds | Admin configures limits and on-reach/after-exceeded action in builder/security UI | Apply per-test policy to new attempts only; never silently change active attempts |
| Randomisation | Question/option shuffle settings | Server-generated fixed order per attempt |

The UI consistently states that browser events are **signals, not proof of misconduct**, and that a browser cannot prevent
a second device, external notes or OS-level tooling (PDF §5 and §8.13).

### 4.8 Analytics (PDF §6)

- Question-wise time, first/last interaction, answer changes and navigation sequence are represented in the test detail,
  reports and result review.
- Keyboard interaction counts are shown as analytics counters, never as captured characters.
- Analytics disclosure appears in the student instructions.
- Real telemetry capture, aggregation and access restriction require the production backend.

### 4.9 Reports, analytics and leaderboard (PDF §7)

| Requirement | Status | Implementation notes |
| --- | --- | --- |
| Student-wise report: identity, test, batch, attempt, times, submission type | Live | Report drawer and print layout |
| Score, %, correct/incorrect/unanswered, pass/fail, rank | Live | Demo result data and charts |
| Question-wise answer, key (when released), marks, time, changes | Live | Result review and report drawer |
| Integrity summary and keyboard/time analytics | Live | Event summary in report/test detail |
| PDF reports for student, test, batch and overall performance | Represented | Print-ready layouts; actual PDF generation is browser print or a future service |
| CSV/Excel export with filters | Live | Client-side CSV downloads with formula-injection escaping |
| Charts: distribution, average, pass %, difficulty, completion | Live | Recharts views on dashboard/reports |
| Printable report with branding, date, unique reference | Live | Print header/footer blocks and reference IDs |
| Leaderboard by score with tie-breakers | Live | Rank, score and time tie-break copy; configuration in leaderboard screen |
| Test-wise and batch-wise scopes; optional anonymity | Live | Scope switch and anonymised identifiers |
| Release gate and admin disable | Live | Pending/released states and visibility settings |
| No private details or other students' answer reports | Live in UI | Leaderboard shows identifiers and scores only |

### 4.10 Security engineering (PDF §8)

The prototype cannot implement server security, but the product surfaces the commitments and the blueprint documents the
architecture. The following table is the handoff checklist for the production team.

| Area | Prototype representation | Production acceptance |
| --- | --- | --- |
| Threat model, asset inventory, ASVS/API Top 10 baseline | Security page posture copy; blueprint §06 | Documented threat model, attack-surface inventory and verification plan |
| Admin MFA, password hashing, reset tokens, lockouts | Implemented in API foundation | Bcrypt cost 12, TOTP MFA with encrypted secrets, single-use reset tokens, login lockout and session revocation; email delivery still pending |
| Secure cookies, rotation, idle/absolute timeout, revocation | Blueprint session panel | Secure/HttpOnly/SameSite cookies, rotation, server-side revocation, CSRF |
| CSP, HSTS, frame-ancestors, CORS allowlist | Blueprint security panel | Headers verified in deployment; exact-origin CORS |
| Object/function/property authorisation | Route guards and role-specific UI | Deny-by-default middleware, ownership checks, allowlisted schemas, pagination |
| Injection/XSS/SSRF/path traversal prevention | Blueprint data and edge panels | Validation, encoding, safe queries, bounded regex, outbound restrictions |
| Answer-key and attempt protection | UI hides keys until release; snapshot copy | Server-only keys, immutable snapshots, server scoring, idempotent save/submit |
| File upload/download security | Import affordances and copy | Allowlists, MIME/signature checks, private storage, authorised short-lived links |
| Infrastructure, secrets, backups | Security architecture panel | TLS, private MongoDB, least-privilege credentials, secret manager, tested restores |
| Rate limits and resource controls | Blueprint build and security copy | Per-account/IP/endpoint limits, body limits, queues, concurrency locks |
| Logging, monitoring, incident response | Audit log screen and copy | Centralised tamper-resistant logs, alerts, retention, incident runbook, clock sync |
| Secure SDLC and dependency management | Roadmap gates | Review, SAST/SCA, secret scanning, SBOM, pinned dependencies, environment separation |
| Penetration testing | Build gate 07 and launch gate 08 | Authorised ASVS/API testing, severity triage, critical/high remediation before launch |

**Honest limitation:** no browser-based control can guarantee cheating prevention or full device control. The product copy
and blueprint explicitly avoid overclaiming (PDF §8.13).

### 4.11 Technology and quality standards (PDF §10–11)

- The prototype follows the intended separation of concerns: React views, data modules, shared UI, route guards, and a
  documented Express/MongoDB boundary in the blueprint.
- Server-authoritative state, transactional scoring, immutable snapshots, incremental answer persistence and idempotent
  submission are documented as production requirements in the flowcharts and README limitations.
- Responsive layouts are verified at desktop, tablet and phone widths; diagrams stack and tables scroll rather than overflow.
- Accessibility basics: semantic landmarks, labelled controls, visible focus styles, keyboard-operable dialogs, adequate
  contrast and reduced-motion support.
- Print layouts are verified at A4; the blueprint currently produces nine pages with one diagram card per page, the
  released student result produces two pages, and the branded admin report fits on one page.

## 5. Non-functional notes

- **Performance:** Mermaid and Recharts are the heaviest dependencies. Mermaid renders only on the blueprint route and
  waits for fonts before measuring labels. Production should code-split the blueprint route and lazy-load diagram types.
- **Browser support:** built and checked in current Chromium. Fullscreen, clipboard and visibility APIs vary by browser;
  the UI treats them as best-effort signals.
- **Data privacy:** demo data is fictional. No analytics, telemetry or external requests are made by the app.
- **Print:** use the in-app **Print blueprint**, **Print report** or browser print. Enable background graphics for the
  navy/cream styling. The blueprint print CSS forces each diagram card onto a new page.

## 6. Known gaps and production backlog

1. Extend the Express/MongoDB API beyond the Phase 2 auth foundation: academic structure, question bank, tests,
   assignments, attempt engine, scoring and reports, with RBAC and ownership middleware on every route.
2. Replace the remaining demo academic data and local fallback with API-backed records; production must use
   `VITE_AUTH_MODE=api` and disable `DEMO_MODE`.
3. Implement question/test versioning, immutable attempt snapshots, server timers, autosave, idempotent submission and
   transactional scoring.
4. Persist integrity events and thresholds; make policy changes apply only to new attempts; build the review workflow with
   reviewer identity, reason and immutable history.
5. Implement CSV/Excel import parsers with row-level validation and queued processing; add PDF report generation.
6. Add audit retention, monitoring, alerting, backups and restore drills; complete the ASVS/API Top 10 verification and
   authorised penetration test before launch.
7. Add automated tests: unit tests for scoring/policy, API integration tests for authorisation and state transitions,
   end-to-end tests for the admin publish → student attempt → release journey, and load tests for concurrent exams.
8. Replace in-memory list edits with API mutations, optimistic UI and conflict handling.

## 7. Acceptance checklist for this prototype

- [x] All client-listed admin and student screens are reachable from the demo login.
- [x] Role-based navigation and route protection work in the browser.
- [x] Phase 2 API auth: bcrypt passwords, server sessions, Admin TOTP MFA, password reset, lockout, session revocation and RBAC primitives, with 17 API tests passing.
- [x] Phase 3/4 API: academic CRUD, student management, CSV import/export, sessions revocation, versioned questions and private media, with 31 API tests passing in total.
- [x] Phase 5/6 API: published test snapshots, random selection, assignments, extensions, reminders and audit trails, with 45 API tests passing in total.
- [x] Phase 7/8 API: server-authoritative attempts, autosave/resume, idempotent submission, integrity thresholds and admin review, with 58 API tests passing in total.
- [x] React login supports API sessions, MFA setup/verification and password reset, with a development-only demo fallback.
- [x] Five-step builder validates and publishes a test in demo state.
- [x] Student can review rules, acknowledge, start an attempt, answer, trigger integrity warnings, submit and view a
      released result.
- [x] Reports, exports and leaderboard release states are represented with demo data.
- [x] Responsive layouts at desktop, tablet and phone widths; no horizontal page overflow.
- [x] Editorial landing page verified at 1920, 1477, 1440, 1280, 1024, 768 and 390 px: centered navigation, interactive Build/Assess/Understand tour, highlighted audience cards and role-aware demo CTAs.
- [x] AICTE-inspired student shell and help centre verified at 1440 px and 390 px.
- [x] Student help centre and 404 contain no backend architecture, diagram, roadmap or blueprint links.
- [x] Print-ready blueprint (9 A4 pages, one diagram per page), released result (2 pages) and admin report (1 page).
- [x] Eight complete Mermaid diagrams with copy/download source.
- [x] Requirements analysis, diagram documentation and README delivered.
