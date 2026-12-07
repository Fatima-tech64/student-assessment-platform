# PRD Compliance Audit Report

**Source document:** `Online_Student_Assessment_Platform_Client_Scope_Automora.pdf`
**Document owner:** Automora Tech Solutions LLP
**Audit date:** 04 December 2026
**Product audited:** Sunrise CyberSec student assessment platform
**Audit type:** Code review, API test run, route smoke test, responsive UI audit

---

## 1. Overall verdict

**The platform does not yet fully meet the PRD end-to-end.**

The admin and student interfaces cover nearly every screen listed in the PRD, and the Express/MongoDB API has a strong foundation for authentication, academic data, questions, tests, assignments, attempts and integrity review. However:

- The running UI is a **high-fidelity prototype** using mock data, local state and browser storage.
- Most admin and student CRUD flows are **not connected to the API**.
- Reports, result release, leaderboard APIs, PDF/Excel generation and per-question analytics are incomplete or missing.
- Several visible actions are simulated with a toast rather than persisted.
- Production security hardening is incomplete.

### Coverage summary

| Area | Status |
| --- | --- |
| Screen/UI coverage of the PRD | High |
| Admin workflows working against persisted data | Partial |
| Student assessment flow working against persisted data | Partial / demo-only |
| API foundation for auth, questions, tests, assignments and attempts | Strong |
| Reports, result release and leaderboard APIs | Missing / partial |
| Question-wise analytics and keyboard/timing analytics | Missing |
| Production security and operations | Partial |

---

## 2. Status legend

- **Working** — implemented and verified in the running app or API.
- **Partial** — UI exists but uses demo/local data, is simulated, or the API/UI are not connected.
- **Missing** — no meaningful implementation found.

---

## 3. Requirement traceability

### 3.1 Roles, login and access control (PRD §2)

| Requirement | Status | Findings |
| --- | --- | --- |
| Exactly two roles: Admin and Student | Working (API/UI) | Role-specific routes and navigation; no extra role exists. |
| Server/API RBAC | Working (API) | `requireAuth` and `requireRole` protect admin and student routers. |
| MFA for Admin | Working (API) | TOTP setup/verify is implemented and covered by API tests. Demo mode intentionally bypasses agent MFA. |
| Secure sessions/cookies | Working (API) | HttpOnly session cookies, SameSite, idle/absolute expiry, revocation. |
| Demo session isolation | Partial | Development fallback stores a demo session in `localStorage`; it is not a security boundary. |

### 3.2 Student and batch management (PRD §3.1)

| Requirement | Status | Findings |
| --- | --- | --- |
| Create/search/filter students | Working (UI demo) | Add, search, batch/status filters and CSV export work against local state. |
| Edit existing student details | Partial | UI has add and profile views, but no complete edit-existing-student form. API supports update. |
| Deactivate/reactivate student | Working (UI demo) | Local state updates; API endpoint exists but UI is not wired. |
| Import students from CSV/Excel | Partial | UI has template, file picker and validation result, but parsing/import is simulated. API import is real. |
| Reset password / resend invitation | Partial | UI shows reset/invite toasts only. API reset and session revocation exist. |
| Batch create/edit/archive/restore | Working (UI demo) | Added archive/restore and edit flows; batch roster and schedule opening work. |
| Assign students to batches | Working (UI demo) | Batch selection in the student form and roster views. |
| Bulk assignment/import validation | Partial | Import is a visual workflow only in the UI. |

### 3.3 Question bank (PRD §3.2)

| Requirement | Status | Findings |
| --- | --- | --- |
| Level/subject/topic categories | Working | Question bank filters by the seven programme levels, subject/topic search, difficulty band, type and status. The API supports course, subject, topic and level. |
| Four question types | Working | Single choice, multiple select, true/false and short answer are supported. |
| Text, options, correct answers, marks, negative marks, explanation, tags | Working (UI demo) | Editor and preview cover these fields. |
| Image/attachment support | Missing in UI | API supports validated question media; editor has no media upload/preview. |
| Add question | Working (UI demo) | Adds to local question bank. |
| Edit existing question | Missing in UI | No edit action on a question row. API supports update/versioning. |
| Duplicate and archive/restore question | Working (UI demo) | Local duplicate/archive actions. |
| Search and filters | Working | Search plus programme-level, difficulty-band, type and status filters; level options always cover Levels 01–07. |
| CSV/Excel import with errors | Partial | Visual validation flow only; API import is real. |
| CSV export | Working | 20-column, one-row-per-question export with separate Option A–F columns, correct option letters and answer text, cleaned multi-line text, status and usage; respects the active filters. |
| Question version/history | Missing in UI | Version copy is displayed, but no history viewer. API exposes versions. |
| Hide answer keys from students | Working (API/UI attempt) | Attempt payloads omit keys; demo result review hides them. Mock keys remain in the client bundle (documented limitation). |

### 3.4 Test / exam builder (PRD §3.3)

| Requirement | Status | Findings |
| --- | --- | --- |
| Course, subject, level, topics and questions | Partial | Subject/level and question selection are present; course and topic selectors are incomplete. |
| Title, instructions, duration, marks, pass %, window, attempt limit, negative marking | Working (UI demo) | Five-step builder and summary cover these. |
| Manual question selection | Working (UI demo) | Checkbox picker. |
| Random question selection | Working (UI demo) | Random pick from filtered set with a configurable count. |
| Question/option shuffling | Working (UI config) | Settings present; student runner does not apply them. |
| Navigation policy: free/sequential/lock previous | Working (UI config) | Settings present; student runner does not enforce them. |
| Preview as student | Working | Builder and test detail preview modals. |
| Publish | Working (UI demo) | Local publish and assignment; API publish is real. |
| Unpublish | Missing in UI | Server endpoint exists. |
| Duplicate test | Partial | Detail/list actions only show a toast. API duplicate is real. |
| Archive/restore test | Working (UI demo) | Board menu, list actions and Archived tab; API archive exists. |
| Permanently delete test | Working (UI demo) | Confirmation modal; API has no delete endpoint. |
| Fixed attempt snapshot | Partial | API implements immutable test versions; UI attempt is not connected to it. |
| Publish validation gate | Working | Missing title/questions/audience blocks publish. |
| Per-test MCQ fullscreen/tab thresholds | Partial | Builder and API support them; student runner uses a fixed four-signal threshold. |
| Practical test without lab/security | Working (UI) | Practical mode is windowed, checks are off, and no lab environment is launched. |

### 3.5 Assignment and scheduling (PRD §3.4)

| Requirement | Status | Findings |
| --- | --- | --- |
| Assign to individual, selected students or a batch | Working (UI demo) | Builder audience controls and assignment views. |
| Availability window and attempts | Working (UI demo) | Start/end window, duration and attempt limit. |
| Late-submission policy | Working (UI demo) | Policy selector included. |
| Separate due date | Partial | End of window is used as the due point; no separate due-date field. |
| Status vocabulary | Partial | UI uses Active/Upcoming/Completed and In progress/Not started; API supports the fuller status list. |
| Extra attempt / time extension with reason | Partial | Dialog records a reason and notifies locally; API endpoint is real but UI is not wired. |
| Calendar/schedule | Partial | Calendar UI is static demo data; API calendar endpoint exists. |

### 3.6 Admin experience and design (PRD §3.5)

| Requirement | Status | Findings |
| --- | --- | --- |
| Plain language, familiar labels, icon + text | Working | Consistent across admin screens. |
| Guided Create Test workflow | Working | Five-step builder with progress and validation. |
| Sensible defaults and inline explanations | Working | Present throughout. |
| Destructive-action confirmations | Working | Archive/delete confirmations added; other destructive flows reviewed. |
| Search, filters, empty states | Working | Students, questions, tests, assignments, reports and security screens. |
| Responsive and readable UI | Working | Audited at 375, 768, 1440 and 1920 px. |
| Professional dashboard | Working | Redesigned around the supplied reference: dark teal admin navigation, compact white top bar with search/status/notifications/user controls, security-art hero, four KPI cards with sparklines, live monitoring card, operations queue, 7-day test activity, integrity donut, performance chart, activity feed and recent submissions. |

### 3.7 Student portal and attempt flow (PRD §4)

| Requirement | Status | Findings |
| --- | --- | --- |
| Secure student login | Working (API) | Real bcrypt login/session when API is running; demo fallback otherwise. |
| Dashboard with assignments, availability, status and history | Working (UI demo) | Visually complete; data is demo/local. |
| Instructions, rules, duration, questions, marks, negative marking, anti-cheating policy | Partial | Rules and acknowledgement exist; exact per-test negative-marking values and policy thresholds are not fully shown. |
| Acknowledgement before start | Working | Required checkbox gate. |
| Distraction-minimised test interface | Working | One-question layout, timer, palette and submit confirmation. |
| Autosave answers | Partial | Browser sessionStorage autosave; API autosave endpoint is real but not wired. |
| Recover after refresh/network loss | Partial | Local draft recovery works; server recovery not connected. |
| Server-authoritative timer and submission | Partial | API implements; demo uses browser timer. |
| Question set from the configured test | Missing in UI | Runner uses static `attemptQuestions`, not the selected question IDs/test configuration. |
| Result release policy | Partial | Result page opens immediately in the demo; no enforced manual/after-window release gating. |
| Prevent access to another student's records | Working (API) | Student ownership filters and RBAC; demo UI is not a security boundary. |

### 3.8 Assessment integrity and anti-cheating (PRD §5)

| Control | Status | Findings |
| --- | --- | --- |
| MCQ fullscreen start/exit and submit exit | Working (UI path) | Start requests fullscreen, gate enforces it, submit exits. Headless audit browser denied permission, so final confirmation needs a manual desktop check. |
| Practical mode disables fullscreen and checks | Working | Fullscreen, tab, page exit, clipboard, right click and tracking are forced off. |
| Tab/window visibility detection | Working (partial) | `visibilitychange` events are logged; focus-loss events are not separately captured. |
| Copy/cut/paste blocking and logging | Working | Clipboard shortcuts/events are blocked and logged. |
| Right-click blocking | Working | Context menu blocked. |
| Text selection suppression | Missing | No selection-deterrence rule was found. |
| Keyboard shortcut logging | Partial | Only Ctrl/Cmd + C/X/V is intercepted; no general keyboard analytics. |
| Multiple concurrent attempts | Working (API) | Unique in-progress attempt constraint and server state machine. |
| Server-authoritative timer | Working (API) | Expiry and auto-submission implemented server-side; UI timer remains local. |
| Integrity event timeline | Working (API/UI demo) | Server records events; admin security screen still uses mock audit data. |
| Configurable fullscreen/tab limits and threshold action | Partial | API applies frozen per-test policy; UI runner uses a fixed four-signal limit. |
| Question/option randomisation | Working (API) | Server snapshot/order logic; student UI does not consume it. |

### 3.9 Timing, behaviour and keyboard analytics (PRD §6)

| Requirement | Status | Findings |
| --- | --- | --- |
| Per-question opened/first interaction/last interaction/save time | Missing | No fields or aggregation found in attempt/result models. |
| Navigation sequence and answer-change counts | Missing | Not persisted. |
| Time spent and unanswered analytics | Missing | Report values are demo calculations, not captured telemetry. |
| Keyboard interaction counts without content | Missing | Only clipboard shortcut blocking exists. |
| Disclosure in student instructions/privacy | Missing | No dedicated analytics collection disclosure. |
| Restricted access to analytics | Not applicable yet | No analytics dataset exists. |

### 3.10 Reports, analytics and leaderboard (PRD §7)

| Requirement | Status | Findings |
| --- | --- | --- |
| Student-wise report data | Partial | Result drawer/print layout exists; data is mock/demo and question timing is fabricated. |
| Question-wise answer, correct answer, marks, time, changes | Partial | Answer review exists; timing/change analytics are not real. |
| Integrity summary in report | Partial | UI copy/event summaries exist; source data is demo/local. |
| Test-wise, batch-wise, overall reports | Partial | UI report scopes and charts exist; no server report API. |
| Downloadable PDF reports | Partial | Browser print/“Save as PDF” print sheet only; no server PDF generation. `ReportExport` and `lib/pdf.js` are unused. |
| CSV export | Working (UI demo) | Client-side CSV downloads with formula escaping; server student/question CSV imports/exports exist. |
| Excel export | Missing | CSV only; no XLSX generation. |
| Filters by date, course, batch, test, level, student, status | Partial | Batch, test, status and text search exist, and the leaderboard has a seven-level filter; the reports date range is static and course/level/student report filters are missing. |
| Charts: distribution, average, pass, completion, difficulty | Partial | Most charts exist; difficulty analytics depends on demo data. |
| Branded printable report with date and reference | Working (UI) | Print sheet includes institute branding, generated date and report reference. |
| Leaderboard by score with tie-breakers | Working (UI demo) | Test and level scopes, a seven-level student filter with 3–4 students per level, filtered metrics/podium, tie-break settings, privacy masking and release toggle. |
| Release-gated leaderboard enforcement | Partial | UI config only; no API or persistent release enforcement. |

### 3.11 Security architecture (PRD §8)

| Area | Status | Findings |
| --- | --- | --- |
| Admin MFA, password hashing, reset, lockout | Working (API) | bcrypt, TOTP, single-use reset, lockout and session revocation; email delivery pending. |
| Secure cookies, rotation, idle/absolute timeout, revocation | Working (API) | HttpOnly/SameSite cookies, session rotation/revocation. |
| CSRF protection | Missing | Not implemented; SameSite/CORS are baseline mitigations only. |
| CSP, HSTS, frame-ancestors, CORS allowlist | Partial | Helmet defaults and exact-origin CORS; no explicit Permissions-Policy evidence. |
| Object/function/property authorisation | Working (API) | Ownership filters, RBAC and allowlisted Zod schemas. |
| Injection/XSS/SSRF/path traversal controls | Partial | Validation and safe path handling exist; no evidence of SSRF-relevant outbound fetch surface. |
| Answer-key and attempt protection | Partial | API attempt payloads omit keys; demo client bundle contains mock keys. |
| Immutable snapshots and server scoring | Working (API) | TestVersion and attempt snapshot; server scoring and idempotent submission. |
| File upload/download security | Working (API) | Size, MIME/signature validation, private storage path and authorised reads. No malware scan. |
| Rate limits and body limits | Working (API) | Global, auth and reset limits; 1 MB body limit. |
| Audit logging | Partial | Audit logs and API exist; audit-log UI is mock. No model-level immutability/retention job. |
| Monitoring, alerts, backups, WAF, incident response | Missing | Not evidenced in the repository. |
| SAST/SCA/secret scanning/SBOM | Missing | CI runs build and API tests only. |
| Penetration testing | Missing | No report or evidence of execution. |
| Threat model/ASVS/API Top 10 verification | Partial | Documented as a future gate; no completed verification report. |

### 3.12 Technology and quality standards (PRD §10–11)

| Requirement | Status | Findings |
| --- | --- | --- |
| MERN architecture | Working | React/Vite frontend, Express/MongoDB API and separated services/routes/models. |
| Server-authoritative attempt engine | Working (API) | Implemented and tested; not connected to the UI. |
| Responsive UI | Working | 16 routes plus admin extras audited at 375/768/1440/1920. |
| Build and API tests | Working | Build passes; 59/59 API tests pass. |
| End-to-end browser tests | Missing | No Playwright/Cypress suite found. |
| Concurrent/load testing | Missing | No load-test evidence. |
| Cross-browser verification | Partial | Current Chromium verified; no evidence for Firefox/Safari/Edge matrix. |

---

## 4. Critical gaps

1. **The UI is not API-integrated.** Students, batches, questions, tests, assignments and attempts render demo data. Edits persist in browser storage or React state, not MongoDB.
2. **The student attempt is not driven by the test builder.** The runner uses a fixed `attemptQuestions` set and a browser timer; it does not consume the test question IDs, random selection, shuffle rules, navigation policy, pass percentage or result release policy.
3. **Reports/result-release/leaderboard APIs are missing.** Result service logic exists, but no admin/student routes expose result release, report generation or leaderboards.
4. **PDF and Excel generation are missing.** The UI uses browser print for PDF and CSV for spreadsheet export.
5. **Question-wise timing and keyboard analytics are absent.** No data capture or aggregation exists.
6. **Per-test integrity policy is not applied by the UI.** The runner uses a fixed four-signal threshold rather than the configured fullscreen/tab limits and action.
7. **Several visible actions are simulated:** student/question import, password reset/invite, test duplication, assignment extension/extra attempt, audit log, leaderboard persistence.
8. **Production security/operations remain incomplete:** CSRF, monitoring/alerting, backup/restore, WAF, SAST/SCA/secret scanning/SBOM and an authorised penetration test.

---

## 5. What is working well

- Admin/student route protection and polished responsive UI.
- Dashboard, test archive/delete/restore and archived-test restore flow.
- MCQ fullscreen gate and practical no-security/no-lab behaviour.
- Question add/duplicate/archive/search, test builder flow, assignment dialogs and reports UI.
- API authentication, sessions, Admin MFA, password reset, lockout, RBAC and validation.
- API academic structure, question versioning/media, test snapshots, assignments, server attempts, autosave, idempotent submission and integrity review.
- CSV exports with formula-injection escaping and branded print layouts.

---

## 6. Verification evidence

- `npm run build` — passed.
- `npm run test:api` - **72/72 tests passing**, 16 suites.
- Responsive audit — 20+ admin/student/landing routes plus key modals and drawers at 375/390/1440. No horizontal page overflow; the exam runner was checked separately in its simulated-fullscreen state.
- Contrast audit — an automated scan of every main admin, student and landing route, plus test detail, test builder, assignments, blueprint and the full landing page, returned zero text findings below 2.6:1. The live exam attempt state was visually reviewed.
- Manual UI checks — test edit/save, archive/restore/delete, batch options, dashboard, question-count control, practical attempt and MCQ fullscreen gate.
- Fullscreen limitation — the headless audit browser denied the Fullscreen API permission; the request/gate/submit-exit code path is present, but final fullscreen confirmation should be performed manually in Chrome/Edge.

---

## 7. Recommended remediation order

### P0 — make the product end-to-end

1. Connect every admin and student screen to the API; disable demo data/fallback in production.
2. Wire the attempt runner to the server snapshot, question set, timer, autosave, submission and per-test integrity policy.
3. Add and wire result-release, report and leaderboard APIs.
4. Implement PDF and Excel generation services.
5. Implement per-question timing, navigation sequence, answer-change and keyboard analytics with student disclosure and admin-only access.

### P1 — complete the functional gaps

6. Add UI edit/media/version history for questions.
7. Add real student/question imports, password resets, invitations and test duplication/unpublish.
8. Enforce assignment extensions/attempts and audit logs through the API.
9. Add focus-loss detection, selection deterrence and configurable keyboard event logging.
10. Build an end-to-end browser test for publish → assign → attempt → submit → release → report.

### P2 — production hardening

11. CSRF protection and explicit security headers/Permissions-Policy.
12. Monitoring, alerting, backups/restore drills, WAF and incident response.
13. SAST/SCA, secret scanning, SBOM, dependency review and CI gates.
14. Authorised ASVS/API Top 10 penetration test and remediation.
15. Load/concurrency testing and cross-browser verification.

---

## 8. Bottom line

The delivery is a strong **stakeholder-review prototype with a serious API foundation**, not a complete production implementation of the PDF. The UI demonstrates the full intended journey, and the API covers the most security-sensitive backend foundations. The remaining work is primarily integration, reporting/analytics, and production hardening — not basic screen design.

---

## 9. Post-audit remediation (same day)

The following functional items from this report were implemented and verified after the original audit snapshot. The verdict above remains until the UI is connected to the API and the production/operations items are evidenced.

| Gap | Remediation | Verification |
| --- | --- | --- |
| Edit existing students | Edit modal with name, email, mobile, batch, course and status; shared-storage persistence | Browser check: edit saved and survived reload |
| Student CSV import | Real CSV parser, row validation, preview, error list and import into the directory | Browser check: valid row imported, persisted |
| Question edit and media | Edit-existing flow, image upload/preview/remove, version increment and history viewer | Browser check: edit v2, image attached, history showed v1/v2 |
| Question CSV import | Real parser, per-row validation, preview and import | Browser check: valid question imported, persisted |
| Test duplicate and unpublish | Real draft copy with navigation; unpublish-to-draft in board, list and detail menus | Browser check: copy created as Draft; T-202 returned to Draft |
| Attempt from configured test | Question IDs, seeded shuffle, navigation policy, pass mark and negative-marking switch are applied | Browser check: configured questions, pass mark and analytics persisted |
| Per-question and keyboard analytics | Open/first/last interaction, answer changes, views, navigation sequence and key-event counts stored in draft/result and API models | Browser check: draft and result contained timing/navigation data |
| Per-test integrity limits | Fullscreen/tab limits and warn vs auto-submit action read from the test; focus-loss detection and cut blocking added | Browser check: gate showed `1F / 2T`, secure class applied |
| Selection deterrence | Selection suppression on the secured MCQ attempt without blocking answer inputs | Browser check: `user-select: none`, `selectstart` prevented |
| Reports and exports | Live result breakdown/timing/change data, keyboard count, Excel export and API CSV/PDF export | API tests: CSV/PDF response checks |
| Leaderboard release and privacy | Shared configuration store; student page respects release gate, masking and batch visibility | Browser check: unreleased gate hid the ranking |
| Result release policy | Shared release record; student result and result list respect manual/after-window policies | Browser check: locked before release, visible after |
| Assignment extension | Minutes/reason persisted and applied to the student attempt duration | Browser check: override persisted; due showed `+15m` |
| Audit and integrity screens | Live activity entries now feed the audit log and integrity event list; reviews and exports append records | Browser check: seeded event visible in both tabs |
| Live monitor scheduling | Dashboard selects the test whose actual window covers now, displays the real end date/time, and refreshes the stale demo T-201 window on load | Browser check: live card showed `Ends today, 10:17 PM`; stored T-201 window moved to 04 Dec 2026 |
| CSRF | Double-submit cookie middleware mounted on `/api/v1`, public token route, client token fetch/retry, CORS header allowlist | API tests: token route and matching/missing token middleware cases |
| Security headers | Explicit `Permissions-Policy` added alongside Helmet defaults | API tests pass; header present |
| Question selection in new tests | New tests start with no hidden default questions; changing subject removes selections outside the new subject; saved IDs are read by the student runner and unrelated fallback questions are blocked | Browser check: published T-207 with Q-1042/Q-1043; the student attempt showed exactly those two questions and no default Nmap question |
| New-test schedule defaults | Assignment dates now default to today/tomorrow rather than the old December fixture | Build verified; defaults computed from the current date |
| Seven-track batch catalogue | Batches are presented as simple cards with a short description, enrolled-student count and a direct “View students” roster. Levels remain Foundation/Intermediate/Advanced; batch records are shared across the app. | Browser check: 7 cards, 20 enrolled students, rosters open with the correct names, no desktop/mobile overflow |
| Track demo questions and tests | Added 28 topic-specific MCQ questions and 7 MCQ tests (4 questions each) mapped to their track batch and demo student. Tests appear in the student portal, not on the batch cards. | Browser check: 7/7 track tests visible; T-303 attempt showed `Question 1 of 4` with the Android APK question |
| Shared batch state | Batches now live in shared storage and feed the builder, student directory, question bank, leaderboard and test detail screens. | Build verified across consumers |
| Student queue is MCQ-only | The demo CEH queue no longer includes the legacy practical papers; those papers remain available to their other cohorts. The student now sees 8 MCQ assessments (7 new track tests + the existing CEH diagnostic). | Browser check: `practicalVisible: false`, 7/7 track tests visible |
| Student batch selector | The Students filter and Add/Edit Student picker read active batches from shared storage, so a new batch appears automatically and an archived batch disappears. The old “Web & Network Pentesting · Batch 02” label was renamed to “Penetration Testing · Batch 02”. | Browser check: 7 active options; created `QA Auto Batch` appeared in both controls; archived it and it disappeared; demo batches restored |
| Level 01–07 mapping | Every track is now shown as `Level 01 · CEH v13 - EC Council`, `Level 02 · Penetration Testing`, through `Level 07 · Cyber Forensics`. Batch cards, student batch filters, test subject filters, test board/detail, the test builder and the student queue/dashboard all use level + subject instead of batch numbers. | Browser check: 7/7 levels visible in batches, tests and student queue; dashboard showed `Level 01 · CEH v13 - EC Council`; no “Batch 01/02” labels on the cards |
| Document question import | In the test builder’s Questions step, an admin can upload a PDF, DOCX, TXT or image. The app extracts numbered questions, A–F options and answer keys (inline or in an end-of-document answer key), previews the result, then adds the questions to the bank and selects them for the test. PDF/DOCX parsing is local; images use OCR. Duplicate question text is reused instead of added twice. | Browser check: a 3-question PDF imported, added to the bank and published as a 3-question test; a DOCX imported 2 questions; a PNG OCR-imported 2 questions. Demo data restored afterwards. |
| Light palette | Replaced the dark workspace theme with the supplied palette: `#FFF9F0` main background, `#FFFFFF` nav/cards, `#FFF3E5` hero, `#E85B35` primary, `#D94832` hover, `#F6C94B` secondary, `#FCE8D5` alternate sections, `#343434` headings, `#666666` paragraphs and `#292929` footer. Loaded via `styles-light.css` last. | Full-page browser sweep across login, admin and student screens found only the charcoal footer as a dark surface; all cards, navigation, heroes, tables, forms and the attempt runner are light and readable. |
| Enterprise neutral theme | Supersedes the warm palette row above. Neutral surfaces now dominate (`#F7F8FA` app, `#FFFFFF` cards/nav, `#EEF1F4` alternates), with muted terracotta reserved for primary actions and selected states (`#D46545` primary, `#B95135` hover/text, `#FCEDE7` selected). Headings `#202B38`, body `#596575`, muted `#84909E`, hairlines `#E5E7EB`; Manrope headings, Inter UI and IBM Plex Mono only for IDs, timestamps and technical labels. Admin, student, landing/login, blueprint, exam, tables, filters, forms, modals, drawers, toasts, charts, badges and print output were aligned. | Production build passes. Full visual sweep at 375/390/1440 across all admin and student routes plus key overlays; automated contrast audit returned 0 low-contrast findings on audited routes; no horizontal page overflow. Warm peach/yellow decorative fills removed in favour of neutral surfaces and functional status colours. |
| Deep teal and gold portal theme | Supersedes the enterprise neutral theme. The login route is now a single-screen portal matching the supplied reference: white header with the Sunrise mark, help and sign-in actions; pale security field with circuit traces, dotted globe and shield; teal-and-gold promise; white secure-access card; and a compact dark teal footer. Shared surfaces use `#F6F9F8`, cards `#FFFFFF`, primary `#013F48`, hover `#002F36`, gold `#C9A227`, deep gold text `#7C5D0E`, headings `#0C3037`, body `#52696B` and hairlines `#E2EAE7`. The seven tracks, charts, Mermaid diagrams, toasts, modals, drawers, tables, forms, badges, test action popovers, exam screens and print rules were re-mapped to the same palette. | Production build passes; API suite passes **65/65**. Login verified at 1536×1024 against the reference, plus 1440×1000, 375×900 and 390×1400 with no horizontal overflow. Admin dashboard, students, batches, security, reports, test builder, student dashboard, my tests, results, help, profile, leaderboard and the attempt gate were visually reviewed in the new palette. |
| Height-aware login scaling | High-DPI laptops expose a short CSS viewport even on a large physical screen (for example 1280×623 at 150% display scaling). The login header, hero, card internals and footer now use bounded `vh` / `vw` clamps from 1141px desktop widths upward. The 1536×1024 reference composition is preserved, while shorter viewports compress spacing, controls and type without changing the design language. | Verified with zero page scroll and zero horizontal overflow at 1280×623, 1280×720, 1366×768, 1440×900 and 1536×1024. Physical 1920×934 (150% scaling) renders the full login — including card footer strip and dark footer — in one screen. |
| Official logo and hero typography | The full Sunrise IT Education lockup supplied by the institute is now stored as a transparent PNG (`public/brand/sunrise-it-education.png`); the black source background is removed and the artwork is used on the login, admin, student and blueprint light chrome. The hero uses a Manrope display face with an Instrument Serif italic accent for “classroom”, plus a larger fluid type scale for the eyebrow, headline, lead, actions and trust row. | Transparent asset verified on white and teal surfaces. Login re-checked at 1280×623, 1440×900 and 1536×1024; admin, student and blueprint headers/sidebars checked at desktop and 390px width. |
| Admin dashboard reference redesign | The admin shell and dashboard now follow the supplied reference: deep teal sidebar with the full lockup, workspace switcher and grouped navigation; slim white top bar with search, security, notification count and user menu; security-art welcome hero with live-session actions; four sparkline KPI cards; live monitoring with latest outcomes; operations queue; 7-day test activity; integrity donut; performance and activity panels; and the recent submissions table with search/status filters. | Production build passes. Checked at 1440×1000, 1280×623 at 150% scaling and 390×900 with no horizontal overflow; all existing admin routes inherit the new shell and remain usable. |
| UI-to-API integration | **Still pending.** The running demo intentionally uses shared browser storage; the API remains a separately tested backend. | Not verified end-to-end |
| SMTP notifications and admin-approved level progression | Dynamic level ladder driven by `Level.progressionOrder`; progression requests are created only from server-scored results; admin review queue, detail drawer, approve/reject actions and student learning-progress panel added. Nodemailer sends the admin review request plus optional approval/rejection emails. | API suite **72/72** across 16 suites, including 7 end-to-end progression tests; production build passes; admin and student progression screens checked at desktop and mobile widths. Live Mailtrap delivery was not run because no sandbox credentials were supplied. |
| Student results removed; level-only catalogue | Student navigation is now Home, My tests and Account only. Results, scores, rankings, leaderboards, result links and result widgets were removed from the student UI, and the student results/leaderboard APIs now return 404. The assignment API returns only assessments for the student's current authorised level; future-level detail and start requests return 403 without exposing the paper. The importer now handles more numbering/option/answer formats plus enhanced OCR for images and scanned PDFs. | API suite **72/72**; progression suite 7/7; parser suite 6/6; browser checks at 1440px and 390px verified no result text, only current-level tests, blocked Level 2 URLs before approval, Level 2-only tests after approval, and a generated image importing 3 questions with answers. |
| Question bank level filters and leaderboard coverage | Question bank filters and displays `Level 01`–`Level 07` from the canonical programme ladder, with difficulty bands kept separate from programme levels. CSV export is now a 20-column, one-line-per-question file. Admin leaderboard student ranking carries 28 students (4 per level), level options always cover all seven levels, and metrics, podium and exports follow the active filter. | Browser checks: 46 seeded questions, 7 level options, synthetic Q-3000 exported as 20 fields with no embedded newline and inline answer markers removed; leaderboard Level 05 filter returned 4 students, 75% average and Meera Kapoor at 80%; all-level ranking returned 28 students with Diya Sharma at 94%. Build passes; parser suite 6/6. |
| Admin assignment visibility and directory polish | Supersedes the current-level queue filter in the demo UI. `studentAssignments` now matches every explicit audience signal — batch name, batch id, legacy batch field, direct student id and “All levels/Mixed” — so tests and activities published from the admin builder reach the assigned student even when the test’s level label differs from the batch. Draft and archived tests stay hidden and cancelled records are excluded; completed assignments remain visible. The Levels directory now shows only level number, level name, status and a short description, with Edit and Students actions; the create/edit form, export and roster drawer use the same fields. The Question bank summary no longer carries the “questions in the working sample” intro: seven equal level tiles show the level code, name and question count. The Difficulty column shows one normalised Easy/Medium/Hard pill per row, and checked toggles now render in deep teal. | Production build passes; parser suite 6/6. Browser checks at 1440px and 390px: a cross-batch Level 07 paper and a directly assigned Level 03 paper both appeared for the Level 01 demo student, while another batch’s paper, a draft and an archived paper stayed hidden; Levels showed the four requested columns with no overflow; Question bank showed 7 level tiles, no sample-size intro and aligned Easy/Medium/Hard values; checked toggles computed `rgb(1, 63, 72)` with the knob translated 16px. |
| Branded report, welcome typography and completed-level queue | The branded report preview now prints every attempt in the active scope instead of the first six; the table spans pages with a repeating header and per-row break protection. Admin and student welcome headings use the landing-page pairing of Manrope 600 with an Instrument Serif italic name accent. The student next-test hero has a white-to-teal gradient, the active student navigation pill uses the admin deep teal, and the countdown card carries a matching card gradient. Assignments from completed or earlier levels are marked `Completed`, sorted below current-level work, shown with a Done control, and counted in a new Completed tab; the dashboard focus skips them, so a Level 02 student no longer sees a Level 01 paper as in progress. | Build passes; parser suite 6/6. Browser checks with demo progression at Level 02: all 12 filtered report attempts rendered in the branded sheet (`sectionBreak: auto`, footer “12 attempts in scope”); greeting computed Manrope 600 plus Instrument Serif 400 italic in teal; active nav computed `rgb(1, 63, 72)` with white text; hero computed a three-layer teal/gold gradient; Level 01 queue rows and both Completed rows showed `Completed`/`Level completed`, `In progress` count was 0, and the dashboard focus moved to the Level 02 paper. Desktop and 390px checks reported no horizontal overflow; mobile tabs wrap so Completed remains visible. |
| Faculty notifications, level visibility and attempt footer | Added a shared faculty-notification store with a student dashboard panel and a live bell popover. The “Notify affected students” switch on extra time/extra attempts now creates a real notification, and notifications are also generated for newly published assessments, assessment updates, withdrawn/restored assessments and level approval/rejection decisions. Notifications target an individual student, batch/level or broadcast, are withheld for future levels, and can be marked read individually or in bulk. Student assignment visibility now caps at the authorised level: current and completed levels appear, future-level papers are hidden even when directly assigned. The attempt question footer gained a pale-teal gradient band with a matching border. | Build passes; parser suite 6/6; API suite 72/72. Browser check: granting a 15-minute extension with notify on created “Extra 15 minutes added” in the student dashboard and bell (3 new, unread dot); a Level 04 paper assigned to a Level 02 student was absent from My tests while a Level 02 paper appeared; Level 01 rows showed Completed; attempt footer computed the teal radial/linear gradient and `rgb(215, 229, 223)` border; desktop and 390px checks showed no horizontal overflow. |
| Login chrome gradient | The public login header and footer bar now carry a subtle green gradient: the header blends white into pale mint with a soft green radial glow, and the footer blends deep teal into a restrained green-teal. | Browser check at 1440px: header computed the white/mint linear gradient with the green radial layer; footer kept white text and gold accents while adopting the greener teal base; no layout or contrast regression. |
| Live assignments schedule and login field focus | The admin Assignments page is derived from the shared live tests and override stores instead of a static seed list. Newly published tests appear immediately; edits, archive/draft removal, status changes, calendar events, student counts and the completion-rate KPI update from the same state. Extra-time and extra-attempt grants now accumulate, persist across reloads and display as `+N min extra time` / `+N extra attempt` chips with an updated due time; surviving legacy overrides are matched by test id and latest timestamp. The login password field no longer shows a second focus box: the field wrapper keeps the single teal focus ring while the native input outline is suppressed. | Browser check: published `QA Real Time Assignment` appeared as `T-207 · WINDOW OPEN` without a reload, with 32 students; granting 15 minutes updated due to `07 Dec 2026, 06:00 PM + 15m`, showed the extra-time chip and persisted `{ minutes: 15 }` in the override store; today’s calendar showed the new event; 13 live rows and dynamic summary counts had no `ASG-` legacy ids; password input computed `outline: 0`, no border/box-shadow, while the wrapper retained the single `rgb(12, 80, 89)` ring. |
| Focus-mode attempt detail | The MCQ attempt screen gained restrained context and texture: a candidate/assessment context bar (name, student ID, level, subject, question/mark/duration totals and server-timed autosave status), a subtle mint/gold page wash with a masked dot grid, gradient progress and palette panels, a question-card accent line and a compact secure-session footer (student ID, autosave protection, IST server time). Desktop sizing is deliberately compact: the content caps at 1320px with a 300px navigator, 24px maximum question type, 13.5px option text and 48px option rows; mobile keeps its own stacked rules. | Browser check at 1536px, 1900px and 390px: the 1536px layout rendered a balanced centered sheet with no oversized type; the 1900px view kept the compact reading width rather than stretching controls; context bar rendered candidate `Aarav Mehta · STU-2026-041`, Level 01 and question totals; footer rendered secure-session/autosave/server-time items; question card showed the teal/gold accent; all widths reported zero horizontal overflow. |
| Import formats, completed state and interaction polish | The document importer now reads `Q28.`-style papers whose options are numbered `1–4` and whose key is a `Correct Answer : 4` line; numbered options are consumed only while they run sequentially from 1, so a following question number is never swallowed. PDFs fall back to page OCR when the text layer yields no questions, DOCX compares raw text with table-aware HTML text, image OCR tries PSM 6/3/4/11 and keeps the best parse, and a failed import exposes an editable **Extracted text** box with **Read this text** retry. Submitted tests now show **Completed / Submitted for review / Done** (no View or Resume link) using actual submissions for the signed-in student. The Instructions → Attempt → Completion stepbar is a set of real buttons: Attempt scrolls to the acknowledgement when unticked and starts/resumes when accepted, Completion explains the faculty review that follows submission. The login footer groups initially sat together in one centred row (52px gap; later superseded by the page-edge footer row below) and stack cleanly on mobile; demo/offline sign-ins no longer raise the “API unavailable” toast. “Ready when you are” was replaced by `N to attempt` / `All caught up`, and the full-screen mode tags were raised to 9.5px text with 12px icons. | Parser suite **8/8**; production build passes. Browser checks: the supplied `C:\Users\Fatim\Downloads\8.jpg` imported 5 questions, 0 skipped, 1 draft without a key, with correct answers D/D/D/B; generated PDF and DOCX imports each found 5 questions; footer at 1912px reported `sameRow: true`, `centered: true`, 52px gap and zero overflow, stacking without overflow at 390px; no toast appeared for either demo sign-in; mode tags computed `9.5px` with 12px icons; a synthetic submission turned the row into `Completed · Submitted for review · Done` with no link; timeline buttons rendered as `BUTTON` with pointer cursors and produced the acknowledgement and completion messages. |
| Completed-test timeline and Level 3 review alert | **Done** on a completed **My tests** row is now a link to `/student/tests/:testId/status`. That page shows a Submitted → Sent for review → level decision timeline with the submission date, attempt details and current access; no scores, rankings or result details are shown. Demo completions are reconciled from already-recorded submissions or the stored completion history (including attempts below the pass mark) so a finished Level 02 paper creates a Level 2 → Level 3 request even when the attempt predates the progression bridge or its submission record is no longer present. The admin dashboard now carries a gold **Level access request** alert naming the student, completed level and requested level; the sidebar **Level requests** item shows the pending count. Demo request filtering is case-insensitive, so stored `Pending` records appear under the Pending tab and in the alert rather than only in the counts. | Production build passes; parser suite **8/8**. Browser checks: clicking the Level 02 Done link navigated to `#/student/tests/T-302/status`, which rendered `Submitted`, `Sent for review` and `Level 03 access requested`; the admin dashboard alert read “Aarav Mehta completed Level 02 and requested Level 03 access”, the sidebar badge showed `1`, and **Level requests** listed `Aarav Mehta · Level 02 → Level 03 · 60% · Pending`; a completion-history-only store with no submission still produced the same alert at 75%; desktop and 390px checks reported zero horizontal overflow. |
| Login footer page-edge alignment | The footer inner bar no longer sits inside the 1600px hero content box. It spans the full page and takes the same responsive inline inset as the header, so the security message starts under the brand and the copyright/legal group ends under the help/sign-in actions. The 640px-and-below layout keeps both groups left-aligned in a clean vertical stack. | Production build passes. CDP browser checks: at 1440px the footer spans 0–1440 with the message at 46.8px and the legal group ending 46.8px from the right; at 1912px it spans 0–1912 with a 50px inset on both sides, exactly matching the header; at 390px the footer stacks (`flex-direction: column`), both groups start at 18px, and `scrollWidth` equals the 390px viewport with no horizontal overflow. |
| Mobile admin rebuild and demo sign-in | The admin workspace now has a dedicated phone layout at 820px and below. Dense tables (students, questions, leaderboard, tests, reports, level requests, security audit, test detail, settings roles and dashboard submissions) become labelled cards instead of clipped horizontal tables; the test board stacks into single-column status groups; filters and page actions stack without squeezing search fields. On the student side, the Level 01–07 progression rail becomes a two-column card grid. Local development and the in-memory demo now bypass admin TOTP, while production and the automated test environment still enforce it. The build uses relative asset URLs so the same `dist/` artifact works at a root domain or under a sub-path. | Production build passes; API suite **72/72** (including the admin MFA enforcement tests). CDP checks at 360×800, 390×844 and 768×1024 found zero page-level horizontal overflow on login, all admin routes and the student dashboard/tests/account routes; level-request rows, question cards, report tables and settings permissions render full width. Deployment instructions added to `README.md` with the `dist/` publish requirement. |

---

## 10. SMTP notifications and admin-approved level progression

**Implemented:** 05 December 2026

This extension keeps the existing Next/Vite front end and Express/MongoDB API. It adds a server-verified, administrator-controlled level ladder: completing a level creates a review request, but the next level is never unlocked automatically. Any number of levels is supported; nothing is hardcoded to Level 1 and Level 2.

### 10.1 Workflow

1. A student submits an assignment and the existing attempt engine scores it on the server.
2. After the `Result` is persisted and released/evaluated, `maybeCreateProgressionRequestForResult` checks `Result.passed`, `manualReviewPending === 0`, the student's current authorised level and the next active `progressionOrder`.
3. If the completed level is the student's current level, one `LevelProgressionRequest` is created and the completion is appended to `StudentProfile.completedLevels`.
4. The API sends the administrator a branded "completion review" email. A failed email is recorded but never rolls back the result, completion history or request.
5. The administrator opens **Level requests**, reviews the server-scored result and student details, then approves or rejects.
6. Approval re-verifies completion, the pending status, the current authorised level and the configured next level before atomically updating `StudentProfile.authorizedLevel`. Rejection stores a reason and leaves access unchanged.
7. The student dashboard shows the current level, completed levels, pending requests, rejections with reasons, locked levels and progression history.

The next active level is always resolved from `Level.progressionOrder`; adding Level 4, Level 5, and so on requires only configuration/seed data.

### 10.2 Database changes

| Model | Change | Purpose |
| --- | --- | --- |
| `Level` | Added `progressionOrder` and a partial unique index on `institute + progressionOrder` | Defines the dynamic progression ladder without disturbing non-progression levels such as difficulty tags |
| `StudentProfile` | Added `authorizedLevel`, `completedLevels[]` (level, assessment, result, score, totalMarks, completedAt) and `progressionUpdatedAt` | Current access plus immutable completion history |
| `LevelProgressionRequest` (new) | Student snapshots, completed/requested level snapshots, assessment/result references, score, total marks, percentage, completion date/status, `Pending/Approved/Rejected`, rejection reason, reviewer/date, admin and student notification status, `dedupeKey` | Durable workflow record and audit surface |
| `LevelProgressionRequest` indexes | Unique on `result`; unique on `student + completedLevel`; queue indexes on `institute + status + createdAt` and `student + status + createdAt` | Prevents duplicate requests and duplicate completions, including concurrent submissions |

### 10.3 API endpoints

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/level-requests` | Admin | Paginated queue with `status` (`all/pending/approved/rejected`), `q` search and status counts |
| GET | `/api/v1/admin/level-requests/:id` | Admin | Full student profile, completion data, scored result breakdown and email-delivery status |
| POST | `/api/v1/admin/level-requests/:id/approve` | Admin | Re-verify and atomically grant the requested next level |
| POST | `/api/v1/admin/level-requests/:id/reject` | Admin | Reject a pending request with a required reason |
| GET | `/api/v1/student/progression` | Student | Current level, per-level status, pending/rejected requests and history |

Students have no endpoint that can change `authorizedLevel` or progression status. Starting an assessment above the student's authorised level is rejected with `403` by the attempt service; assignment detail and assignment lists also expose `levelLocked` and a lock reason.

### 10.4 Email notifications

Nodemailer is used only inside the API process, with a reusable service and separate templates:

- `server/src/services/email.service.js`
- `server/src/templates/emailLayout.js`
- `server/src/templates/levelCompletionAdminEmail.js`
- `server/src/templates/levelApprovalStudentEmail.js`
- `server/src/templates/levelRejectionStudentEmail.js`

Each request stores `adminNotification` and `studentNotification` delivery state (`pending`, `sent`, `failed`, `not_configured`, `skipped`) with timestamps, message id and a bounded error string. Sends are skipped when already `sent`, and SMTP/network failures are logged without changing assessment, approval or access records.

Required environment variables (backend only, never returned by the API):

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

Email subjects follow the configured level names, for example:

- `Level 1 Completed – Level 2 Access Approval Required`
- `Level 2 access approved – Sunrise Assessment`
- `Level 2 access request update – Sunrise Assessment`

The administrator email includes student name, ID, email, completed level, assessment, score, completion date, requested level, current status and a **Review Student Request** button pointing at the authenticated admin queue.

### 10.5 Frontend

- Admin sidebar entry **Level requests** and route `/admin/level-requests`.
- Admin dashboard compact progression panel with pending count.
- Filter tabs (All/Pending/Approved/Rejected), search, responsive table and request drawer.
- Drawer shows student details, completion information, assessment result breakdown, rejection reason and notification delivery status.
- Approve and reject confirmation modals with loading/error/success states; duplicate actions are safely rejected by the API.
- Student **My learning progress** panel on the dashboard with current access, completed/unlocked/awaiting/rejected/locked statuses, rejection reason and expandable history.
- Existing demo mode uses `sunrise-level-progression` in browser storage; API mode calls the endpoints above. The seeded demo request is `LPR-DEMO-001` (Aarav Mehta, Level 1 -> Level 2).

### 10.6 Security controls

- Completion is derived from the server-scored `Result`, never from frontend payloads.
- All progression routes require an authenticated session; admin routes require the `admin` role.
- Approval is a conditional `Pending -> Approved` transition and re-checks the passed result, level pair and current authorised level.
- Duplicate approvals and rejection of reviewed requests return `409`.
- Student ownership is enforced on the student progression route, attempt start, assignment detail and assignment list.
- Rejection never changes `authorizedLevel`.
- Progression events are written to the audit log: `level_progression.requested`, `.approved`, `.rejected`.
- SMTP credentials remain in the API environment and are excluded from all response serializers.

### 10.7 Verification and limitations

- `npm run test:api` - **72/72 tests passing**, 16 suites.
- `server/test/level-progression.test.js` - 7 tests covering Level 1 completion, single request under duplicate submits, admin email, locked Level 2 access, student-forbidden admin routes, Level 2 approval and email, SMTP failure without data loss, Level 2 -> Level 3, duplicate approval rejection, and rejection keeping access locked.
- `npm run build` - passed.
- Admin queue, request drawer, approval flow and student progress panel were checked in the browser at 1440px and 390px.
- Live Mailtrap delivery was **not** verified because no SMTP sandbox credentials were supplied; SMTP behavior was tested with an injected fake transport, including failure handling.
- A live HTTP end-to-end run against `npm run dev:api:memory` verified API login, assignment start, a 20/20 scored submission, progression request creation, admin queue/detail, approval, `not_configured` email status and Level 2 access; the API-mode admin and student UIs rendered the real records. A deployed MongoDB environment was not used; API integration tests use `MongoMemoryServer`.

