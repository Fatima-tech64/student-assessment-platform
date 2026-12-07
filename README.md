# Sunrise CyberSec — interactive student assessment platform

A high-fidelity React prototype and working API for Sunrise Institute's cyber security assessment portal. The interface
uses Sunrise CyberSec's dark navy, orange, gold and cyan identity across a redesigned landing page, admin workspace and
student portal.

The delivery is an **interactive front-end prototype** plus a **production-bound API**. The prototype uses demo data
and simulated assessment behaviour. The API includes a working Express/MongoDB service, health checks, structured
errors, request tracing, real authentication, server-side sessions, Admin TOTP MFA, password reset, login lockout,
role-based authorization, the academic structure (courses, subjects, topics, levels, batches and student profiles,
with CSV import/export), a versioned question bank with private media storage, published test snapshots,
student/batch assignments with scheduling, and a server-authoritative attempt engine with integrity events and admin
review.

## Quick start

### UI prototype only

```bash
npm install
npm run dev       # http://127.0.0.1:5173
npm run build     # production build in dist/
npm run preview   # preview the built app
```

When the API is offline, `VITE_AUTH_MODE=auto` starts a local demo session so the prototype remains usable.

### Full stack with an in-memory demo database

```bash
npm run dev:demo  # web on :5173, API on :4000, seeded in-memory MongoDB
```

### Full stack with MongoDB

```bash
cp server/.env.example server/.env
docker compose up -d mongodb
npm run seed:api
npm run dev:all
```

See [`server/README.md`](server/README.md) for API routes, auth flows, scripts and security notes. Node 20+ is
recommended.

### Deploy the built app

Always publish the generated `dist/` directory, not the repository root. The source entry point contains JSX and
cannot run as a static file:

```bash
npm ci
npm run build
# publish dist/ on Vercel, Netlify, GitHub Pages or any static host
```

- The build uses relative asset paths, so it works at a domain root and under a deployment sub-path.
- Routing is hash-based (`/#/login`, `/#/admin`, `/#/student`), so no SPA rewrite rule is required.
- If only the frontend is deployed, sign-in falls back to the local demo workspace. If the API is deployed, set
  `VITE_API_URL` and `VITE_AUTH_MODE=api` at build time. Use `auto` only for demos that may fall back to browser data.
- Do not deploy `index.html`, `src/` or the repository root directly; doing so leaves the page without compiled CSS,
  JavaScript and fonts.

## Demo accounts

Open `/#/login` and choose **Administrator** or **Student**. Passwords are prefilled for the demo.

| Role | Email | Password | Lands on |
| --- | --- | --- | --- |
| Admin | `priya.nair@sunrisecybersec.in` | `Sunrise@2026` | Admin dashboard |
| Student | `aarav.mehta@student.sunrisecybersec.in` | `Sunrise@2026` | Student dashboard |

With the API running, passwords are verified server-side and the session is stored in an HttpOnly cookie. Without the
API, the local demo fallback is used. In production, set `VITE_AUTH_MODE=api` so the fallback is disabled. Use **Sign
out** in the sidebar or student profile menu to revoke the session.

## What is included

### Admin workspace

| Route | Screen | Highlights |
| --- | --- | --- |
| `/admin` | Dashboard | KPIs, activity, schedule, performance charts, integrity watchlist |
| `/admin/students` | Students | Search, filters, add/import drawers, profile drawer, CSV export, deactivate/reactivate, reset link |
| `/admin/batches` | Batches | Batch cards, capacity and performance, roster dialog |
| `/admin/questions` | Question bank | Level/topic filters, question editor, duplicate/archive, import template and validation flow |
| `/admin/tests` | Tests | Kanban and table views, statuses, duplicate/archive, preview |
| `/admin/tests/new` | Five-step builder | Basics → Questions → Rules & security → Assign → Review & publish, with validation |
| `/admin/tests/:testId` | Test detail | Overview, question snapshot, assignments, integrity events, print-ready summary |
| `/admin/assignments` | Assignments | Schedule/calendar view, status tracking, extra attempt and time-extension dialog |
| `/admin/reports` | Reports | Filters, charts, student-wise report drawer, CSV export, print layout |
| `/admin/leaderboard` | Leaderboard | Test/batch scopes, tie-break explanation, visibility settings |
| `/admin/security` | Security & audit | Integrity thresholds, review queue, audit log, security posture copy |
| `/admin/settings` | Settings | Institute profile, assessment defaults, branding/notices, roles & access |
| `/admin/blueprint` | Project blueprint | Same blueprint inside the admin shell |
| `/blueprint` | Standalone blueprint | Public, printable architecture and flow documentation |

### Student portal

| Route | Screen | Highlights |
| --- | --- | --- |
| `/student` | Dashboard | AICTE-inspired workspace shell with hero, next assessment, snapshot stats, filterable queue, released results, study plan, readiness ring, cohort board and notices |
| `/student/instructions/:testId` | Instructions | Rules, duration, marks, negative marking, integrity policy, explicit acknowledgement |
| `/student/attempt/:testId` | Test runner | Distraction-minimised layout, timer, palette, autosave states, fullscreen/tab/clipboard signals, submit confirmation |
| `/student/result/:testId` | Released result | Score, rank, topic breakdown, question review, print-ready report |
| `/student/results` | Results | Released and pending results, attempt history |
| `/student/leaderboard` | Leaderboard | Release-gated class leaderboard |
| `/student/help` | Help centre | Searchable student FAQs, live-attempt guidance, assessment-desk contacts and accessibility notes — no architecture or blueprint content |

Login, password recovery copy, 404 and empty/error states are also covered. The sign-in page uses a light editorial
landing layout with a layered workspace card, role switch, trust notes and a platform overview; the student portal uses a
dedicated sidebar shell with a profile card, readiness meter and light top bar.

## Design and interaction notes

- **Brand system**: navy sidebar `#0c1727`, cream canvas `#f5f6f2`, lime accent `#abd04a`; Manrope headings and Inter body.
- **Sign-in**: light editorial landing page with persistent Platform / For students / For institutes tabs at every width, a balanced hero and workspace card, an interactive Build → Assess → Understand tour, audience split, customer quote and role-aware demo CTAs.
- **Student workspace**: AICTE-inspired sidebar and light top bar with a profile card, readiness meter, notifications and help centre.
- **Student flow**: instructions → attempt → result, with one primary action per screen. The attempt screen keeps only the timer, save state, integrity count, question and navigation; the result page uses a single column with question review collapsed until requested.
- **Enterprise conventions**: breadcrumbs, kanban/table toggles, status chips with explicit labels, drawers, modals,
  confirmation prompts, command palette (`Ctrl/Cmd + K`), empty states and toasts.
- **Guided builder**: five steps with a persistent summary rail, inline validation and a publish gate. Publishing freezes
  the question snapshot for attempts.
- **Responsive**: sidebar becomes an off-canvas drawer, tables switch to scrollable/compact layouts, builder rails stack
  into a summary card, and blueprint diagrams stack at phone widths.
- **Print-ready**: blueprint, student result and admin report/test pages have dedicated print rules. Blueprint diagrams
  print one card per A4 page (9 pages total in the current build); a released result prints as two A4 pages and the
  branded admin report as one.
- **Integrity language**: browser signals are described as detectable policy events, not proof of misconduct. Answer keys
  are never shown in the student exam UI; the demo result page reveals them only after release.
- **Student-safe help**: student navigation and 404s never surface the architecture blueprint, Mermaid diagrams or build
  roadmap. Those remain available to administrators at `/admin/blueprint` and at the standalone `/blueprint` route.

## Implementation blueprint

`/#/blueprint` documents eight Mermaid diagrams:

1. Platform map
2. Admin test lifecycle (two linked panels)
3. Student attempt lifecycle (two linked panels)
4. Attempt state machine
5. Integrity policy flow (two linked panels)
6. Security architecture (two linked panels)
7. Core data relationships
8. Build roadmap (Gantt)

Each card has **Copy source**, an expandable **Source** panel and per-panel copy actions. The page header can download all
sources as a Markdown file with one fenced Mermaid block per graph, or print the full blueprint.

## Project structure

```text
src/
  components/           Shared UI, logo, command palette, layouts
  context/              Demo session, in-memory records, toasts
  data/                 Mock data and Mermaid diagram sources
  lib/                  Formatting, CSV helpers and API client
  pages/                Login, blueprint, 404, admin and student screens
  styles*.css           Tokens, auth landing, dashboard, pages, student shell, blueprint, responsive/print
server/
  src/                  Express app, config, MongoDB, routes, middleware, models, seed
  test/                 API health and MongoDB integration tests
docs/
  phase-0-scope-freeze.md
  phase-2-authentication.md
  phase-3-4-academic-question-bank.md
  phase-5-6-tests-assignments.md
  phase-7-8-attempts-integrity.md
  project-build-flow.md
  requirements-analysis.md
  flowcharts.md
```

## Prototype and foundation limits

- The Admin Students, Batches, Question Bank, Tests, Test Builder, Assignments and Security screens still render demo
  state. The Phase 3–8 APIs are complete and tested; connecting those screens is the next UI integration step.
- The student dashboard, instructions and attempt runner still use demo data and a browser timer. The live assignment
  and attempt APIs are ready, but those screens are not wired to them yet.
- Authentication and sessions are real when the API is running. The `auto` development fallback uses local demo data
  only when the API is unreachable; production must use `VITE_AUTH_MODE=api`.
- The API now covers health, institute branding, authentication/session/RBAC, the academic structure, question bank,
  published tests, assignments, server-authoritative attempts and integrity review. Scoring, result release and
  reporting APIs are not implemented yet.
- The attempt timer, autosave and integrity signals remain simulated in the browser prototype. The server exposes real
  timestamps, saves, submission and event logging, but the UI is not yet wired to them.
- Mock answer keys exist in the client bundle for demonstration. A production build must keep keys and marking rules
  server-side and expose them only after release. Server question-bank answer keys, test previews and snapshots are
  Admin-only.
- Some local UI actions, reports and previews are still simulated; server CSV imports and exports for students and
  questions are real. Assignment and attempt API data are not yet shown in the UI.
- Email delivery, PDF generation, CSRF tokens, audit retention, WAF and monitoring are still pending later phases.

## Documentation

- [`server/README.md`](server/README.md) — API setup, auth flows, academic, question-bank, test, assignment, attempt and
  integrity endpoints, tests and security notes.
- [`docs/phase-0-scope-freeze.md`](docs/phase-0-scope-freeze.md) — signed-off scope, frozen navigation, integrity defaults and UAT scenarios.
- [`docs/phase-2-authentication.md`](docs/phase-2-authentication.md) — auth/session/MFA/RBAC implementation and verification.
- [`docs/phase-3-4-academic-question-bank.md`](docs/phase-3-4-academic-question-bank.md) — academic structure, student
  management, question versioning and private media implementation.
- [`docs/phase-5-6-tests-assignments.md`](docs/phase-5-6-tests-assignments.md) — immutable test snapshots, random
  selection, assignment scheduling, extensions, reminders and audit implementation.
- [`docs/phase-7-8-attempts-integrity.md`](docs/phase-7-8-attempts-integrity.md) — server-authoritative attempts,
  autosave/resume, idempotent submission, integrity events, thresholds and admin review.
- [`docs/project-build-flow.md`](docs/project-build-flow.md) — dependency-ordered build plan from UI prototype to production
  MERN platform, including data model, API groups, delivery gates and the simplified navigation model.
- [`docs/requirements-analysis.md`](docs/requirements-analysis.md) — requirement traceability, scope decisions and
  production handoff notes.
- [`docs/flowcharts.md`](docs/flowcharts.md) — diagram catalogue, full Mermaid sources and implementation guidance.
