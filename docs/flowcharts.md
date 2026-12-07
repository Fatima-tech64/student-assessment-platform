# Flowcharts and implementation blueprint

This document is the written companion to the in-app blueprint at `/#/blueprint` (public) and `/#/admin/blueprint`
(inside the admin shell). The Mermaid sources below are the same sources rendered in the app, so they can be copied
directly into Mermaid Live, documentation or an implementation ticket.

## How to read the diagrams

- **Rounded/rectangular nodes** are actions or records; **hexagons** are decisions and policy gates; **cylinders** are
  data stores.
- Colour is semantic: navy = edge/API, lime = domain/safe path, amber = policy gate, blue = student signals, purple =
  records/stores, red = action or auto-submit.
- Lifecycle diagrams are split into **linked panels** where the full flow would otherwise be too tall to read or print.
  Read left to right (or top to bottom on mobile); the `next` marker connects the panels.
- The diagrams describe the intended production behaviour. The interactive prototype simulates timers, autosave, scoring
  and integrity events in the browser.

## Diagram index

| # | Diagram | Tag | Shape |
| --- | --- | --- | --- |
| 01 | Platform map | Architecture | Single graph |
| 02 | Admin test lifecycle | Admin flow | 2 linked panels |
| 03 | Student attempt lifecycle | Student flow | 2 linked panels |
| 04 | Attempt state machine | State | Single graph |
| 05 | Integrity policy flow | Integrity | 2 linked panels |
| 06 | Security architecture | Security | 2 linked panels |
| 07 | Core data relationships | Data | Single graph |
| 08 | Build roadmap | Delivery | Single graph |

---

## 01. Platform map

_React clients, Express API, domain services and data stores_

A single API boundary keeps role checks, validation and audit logging consistent for both portals. The admin workspace and student portal share the design system but never share permissions.

- Both portals enter through the same edge and API, so validation, session checks and audit logging cannot drift between admin and student code.
- The admin workspace and student portal share components and tokens but never share permissions. The API is the trust boundary.
- MongoDB holds transactional records; object storage holds media and generated exports; email is an outbound side effect and never receives answer keys.
- In production, split domain services by responsibility but keep a single authorisation middleware and a single audit event schema.

```mermaid
flowchart LR
  subgraph Clients["Clients"]
    A["Admin workspace<br/>React + Vite"]
    S["Student portal<br/>React + Vite"]
  end
  subgraph Edge["Edge & API"]
    W["WAF / TLS 1.3"]
    API["Express API<br/>REST + validation"]
    AUTH["Session & RBAC<br/>HttpOnly cookies + TOTP"]
  end
  subgraph Domain["Domain services"]
    USERS["Students & batches"]
    BANK["Question bank<br/>levels + versions"]
    BUILDER["Test builder<br/>& scheduling"]
    ENGINE["Attempt engine<br/>snapshot + server timer"]
    INTEGRITY["Integrity policy<br/>& event timeline"]
    REPORTS["Reports<br/>& leaderboard"]
  end
  DB[("MongoDB<br/>encrypted at rest")]
  FILES[("Object storage<br/>media & exports")]
  MAIL["Email /<br/>notifications"]
  A --> W
  S --> W
  W --> API
  API --> AUTH
  AUTH --> USERS
  AUTH --> BANK
  AUTH --> BUILDER
  AUTH --> ENGINE
  AUTH --> INTEGRITY
  AUTH --> REPORTS
  USERS --> DB
  BANK --> DB
  BUILDER --> DB
  ENGINE --> DB
  INTEGRITY --> DB
  REPORTS --> DB
  BANK --> FILES
  REPORTS --> FILES
  API --> MAIL
  classDef client fill:#EDF3FD,stroke:#9DB6E6,color:#1F3557
  classDef edge fill:#0C1727,stroke:#0C1727,color:#F5F8FB
  classDef domain fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  classDef data fill:#F4F1FC,stroke:#CFC4EE,color:#56439B
  class A,S client
  class W,API,AUTH edge
  class USERS,BANK,BUILDER,ENGINE,INTEGRITY,REPORTS domain
  class DB,FILES,MAIL data
```

---

## 02. Admin test lifecycle

_From signed-in administrator to released results_

The five-step builder is a validation gate, not just a visual wizard. A test cannot be scheduled until basics, question selection and audience rules pass. Publishing freezes the question set for every attempt.

- The five-step builder is a validation gate, not just a visual wizard. Publishing requires basics, questions and an audience.
- Publishing freezes the question set for every attempt. Later bank edits create new versions and do not mutate a live paper.
- The run phase owns scheduling, attempt creation, server time, monitoring and forced closure.
- Evaluation and release are separate states: scoring can finish while results remain pending a release policy or manual review.

#### Panel 1 · Author and validate

```mermaid
flowchart TD
  A["Admin signs in<br/>MFA + RBAC"] --> B["Create or edit test"]
  B --> C["Five-step builder<br/>1 Basics · 2 Questions · 3 Rules<br/>4 Assign · 5 Review & publish"]
  C --> D{{"Validation passes?"}}
  D --> C
  D --> E["Scheduled test<br/>attempt snapshot fixed"]
  classDef step fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  classDef gate fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  class C step
  class D gate
```

#### Panel 2 · Run, evaluate and release

```mermaid
flowchart TD
  F["Window opens<br/>server creates attempts"] --> G["Live test<br/>fixed snapshot + server timer"]
  G --> H["Monitor submissions<br/>window closes · force-submit incomplete"]
  H --> I["Evaluate and release<br/>objective + manual review · release policy"]
  I --> J["Leaderboard<br/>if enabled"]
  I --> K["Reports, exports<br/>and audit trail"]
  J --> K
  classDef live fill:#0C1727,stroke:#0C1727,color:#F5F8FB
  classDef gate fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  classDef step fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  class G,H live
  class I gate
  class J,K step
```

---

## 03. Student attempt lifecycle

_Instructions, acknowledgement, resilient attempt and release_

The student sees the rules before starting and acknowledges them explicitly. The server creates the attempt snapshot and owns the timer. Answers autosave; submission is idempotent and safe to retry.

- The student must acknowledge the rules before the server creates an attempt snapshot.
- The server owns the start time, duration and end time. The browser timer is only a display of server state.
- Answers autosave; submission is idempotent and safe to retry. Refresh or reconnect resumes the same attempt while time remains.
- A result can be pending while review is incomplete. The result page only exposes keys when the release policy allows it.

#### Panel 1 · Access and attempt

```mermaid
flowchart TD
  A["Student signs in"] --> B["Dashboard lists<br/>assigned tests"]
  B --> C["Instructions and rules<br/>duration · sections · conduct"]
  C --> D{{"Within window and<br/>attempt allowed?<br/>No → expired"}}
  D --> F["Attempt snapshot<br/>server timer starts"]
  F --> G["Answer questions<br/>autosave · integrity events logged"]
  G --> I{{"Submitted or<br/>time ended?"}}
  I --> F
  I --> J["Idempotent submission<br/>saved answers"]
  classDef student fill:#EDF3FD,stroke:#9DB6E6,color:#1F3557
  classDef gate fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  classDef secure fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  class A,B,C student
  class D,I gate
  class F,G,J secure
```

#### Panel 2 · Score and release

```mermaid
flowchart TD
  K["Score objective answers<br/>plus manual review queue"] --> L{{"Release policy met?"}}
  L --> M["Result pending<br/>student sees status"]
  L --> N["Result page<br/>score + topic breakdown"]
  N --> O["Leaderboard<br/>if enabled"]
  M --> O
  classDef gate fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  classDef result fill:#F4F1FC,stroke:#CFC4EE,color:#56439B
  classDef secure fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  class L gate
  class K secure
  class M,N,O result
```

---

## 04. Attempt state machine

_Canonical statuses used by both portals_

Statuses are computed from server records. An expired window, a policy auto-submit and a student submit all create distinct, auditable outcomes. Evaluation never relies on browser-supplied scores.

- Statuses are computed from server records, not from browser flags.
- Student submit, policy auto-submit and window expiry are distinct auditable outcomes.
- Only approved admin actions may extend time or grant an extra attempt; every change records a reason and reviewer.
- Evaluation never trusts browser-supplied scores, marks or timestamps.

```mermaid
stateDiagram-v2
  [*] --> NotStarted
  NotStarted --> InProgress : Start attempt
  InProgress --> InProgress : Autosave / navigation
  InProgress --> Submitted : Student submits
  InProgress --> AutoSubmitted : Timer or policy limit
  InProgress --> Expired : Window closes
  Submitted --> Evaluated : Scoring and manual review
  AutoSubmitted --> Evaluated : Scoring and review
  Evaluated --> Released : Release policy met
  Released --> [*]
  Expired --> [*]
```

---

## 05. Integrity policy flow

_Detect, normalise, apply thresholds and keep a review trail_

Each signal is recorded with test, attempt, actor and timestamp. Configured limits decide whether the student sees a warning, the attempt auto-submits, or the case waits for human review. The UI states clearly that these are signals, not proof.

- Browser signals are normalised before storage: visibility changes, fullscreen exits, clipboard attempts and supported shortcuts.
- Each event carries the test, attempt, actor, server timestamp and policy action. Signals are not proof of misconduct.
- Thresholds are configured per test. The policy can warn, auto-submit, block an action or wait for review.
- Review decisions, reviewer identity and reasons become part of an append-only timeline.
- Treat the capture and response halves as separate services so a burst of client events cannot block submission.

#### Panel 1 · Capture and normalise

```mermaid
flowchart TD
  A["Browser signals<br/>visibility · fullscreen<br/>clipboard · shortcuts"] --> F["Event normaliser"]
  F --> G["Server timestamp<br/>+ attempt context"]
  G --> H["Append-only<br/>event log"]
  classDef signal fill:#EDF3FD,stroke:#9DB6E6,color:#1F3557
  classDef store fill:#F4F1FC,stroke:#CFC4EE,color:#56439B
  class A signal
  class F,G,H store
```

#### Panel 2 · Threshold and review

```mermaid
flowchart TD
  I{{"Configured<br/>threshold crossed?"}}
  I -- No --> J["Record only"]
  I -- Limit reached --> K["Student warning<br/>answers saved first"]
  I -- Limit exceeded --> L["Auto-submit<br/>or block action"]
  J --> M["Administrator review"]
  K --> M
  L --> M
  M --> N["Decision recorded<br/>reviewer + reason"]
  N --> O["Immutable audited<br/>timeline"]
  classDef gate fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  classDef action fill:#FCF0EE,stroke:#EBC5C0,color:#A93C37
  classDef review fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  classDef store fill:#F4F1FC,stroke:#CFC4EE,color:#56439B
  class I gate
  class K,L action
  class J,M,N review
  class O store
```

---

## 06. Security architecture

_Defence in depth around sessions, roles and records_

TLS, rate limits, secure cookies, server-side RBAC, validation and append-only audit logs form the baseline. Secrets never reach the browser. Answer keys are excluded from student API responses.

- TLS and the WAF protect the public edge; schema validation rejects malformed requests before business logic runs.
- Session and role checks are server-side. Hiding a button in React is never access control.
- Domain services receive the minimum data needed for the screen. Answer keys and marking rules stay server-side until release.
- Audit and monitoring are append-only and alert on repeated failures, privilege escalation and abnormal exports.
- MongoDB, the secret manager and the notification service sit behind the application network; secrets never reach the browser.

#### Panel 1 · Edge and access

```mermaid
flowchart TD
  U["Administrator / student"] -->|"HTTPS · TLS 1.3"| W["WAF and rate limiting"]
  W --> API["Express API<br/>schema validation"]
  API --> S["Session and role checks<br/>HttpOnly cookies · rotation · idle lock<br/>server-side RBAC"]
  S --> D["Domain services<br/>minimum necessary data"]
  classDef edge fill:#0C1727,stroke:#0C1727,color:#F5F8FB
  classDef auth fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  classDef guard fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  class W,API edge
  class S auth
  class U,D guard
```

#### Panel 2 · Stores and oversight

```mermaid
flowchart TD
  P["All API and domain events"] --> L["Audit and monitoring<br/>append-only log · alerts"]
  E["Domain services"] --> DB[("MongoDB<br/>encryption + backups")]
  E --> V["Secret manager<br/>keys and tokens"]
  E --> MAIL["Notification service<br/>no answer keys"]
  classDef data fill:#F4F1FC,stroke:#CFC4EE,color:#56439B
  classDef guard fill:#F7FAED,stroke:#C6D99A,color:#3E5310
  classDef auth fill:#FDF4E5,stroke:#EDD4A8,color:#8F5D0D
  class P,L auth
  class E guard
  class DB,V,MAIL data
```

---

## 07. Core data relationships

_Versioned questions, immutable attempts and traceable results_

Question versions preserve historical questions. Attempts reference a fixed version, not the current bank record. Results and integrity events point back to the attempt so every report can be reconstructed.

- A question has versions. A test references question versions through `TEST_QUESTION`, so editing the bank cannot change an active paper.
- An attempt belongs to one student and one test, and stores the fixed snapshot used at start.
- Answers, integrity events and the result all point back to the attempt so a report can be reconstructed exactly.
- Leaderboard entries reference the result, not a copied score, so release and tie-break rules stay consistent.

```mermaid
erDiagram
  BATCH ||--o{ STUDENT : enrolls
  STUDENT ||--o{ ATTEMPT : takes
  TEST ||--o{ ASSIGNMENT : assigned_as
  BATCH ||--o{ ASSIGNMENT : receives
  QUESTION ||--o{ QUESTION_VERSION : versions
  TEST ||--o{ TEST_QUESTION : snapshots
  QUESTION_VERSION ||--o{ TEST_QUESTION : referenced_by
  ATTEMPT ||--o{ ANSWER : contains
  ATTEMPT ||--o{ INTEGRITY_EVENT : logs
  ATTEMPT ||--|| RESULT : produces
  RESULT ||--o{ LEADERBOARD_ENTRY : ranks
  TEST ||--o{ ATTEMPT : instantiates
```

---

## 08. Build roadmap

_Ten weeks from sign-off to hypercare_

Every phase ends with a demonstrable gate. Security hardening and UAT are not deferred to the end; load, backup and review workflows are tested before launch.

- The ten-week plan is gated: each phase ends in something demonstrable, not just a status meeting.
- Security hardening, load testing, backup restore and review workflows are scheduled before launch week.
- The Gantt is a planning view. The eight gates below are the delivery contract and should be tracked as exit criteria.
- Use the source panel to copy the Mermaid Gantt into planning documentation or adapt the dates.

```mermaid
gantt
  title Delivery roadmap - 10 weeks
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  section Discovery
  Scope and UX sign-off :d1, 2026-01-05, 7d
  section Foundation
  Auth RBAC and design system :d2, after d1, 7d
  section Build
  Admin core :d3, after d2, 14d
  Student exam engine :d4, after d3, 14d
  Integrity and analytics :d5, after d4, 7d
  Reports and leaderboard :d6, after d5, 7d
  section Launch
  Hardening and pen test :d7, after d6, 7d
  UAT and launch :d8, after d7, 7d
```

---

## Delivery gates

| When | Phase | Demonstrable exit criterion |
| --- | --- | --- |
| Week 1 | Discovery & UX sign-off | Written UX + scope approval |
| Week 2 | Foundation & security baseline | Auth + RBAC tests pass |
| Weeks 3–4 | Admin core | Admin can publish a test end-to-end |
| Weeks 5–6 | Student exam engine | Attempt survives refresh and network loss |
| Week 7 | Integrity & analytics | Policy applied consistently + audited |
| Week 8 | Reports & leaderboard | Reports reconcile with raw scores |
| Week 9 | Hardening & penetration test | No open critical/high findings |
| Week 10 | UAT & launch | Signed UAT + go-live checklist |

## Printing and export

- The standalone blueprint prints as **nine A4 pages**: hero + platform map, then one diagram card per page, then the
  delivery gates. The print CSS forces a page break before every diagram card after the first and keeps each card
  `break-inside: avoid`.
- Wide or tall diagrams are split into linked panels so labels stay legible in print. The security diagram stacks its two
  panels; the roadmap Gantt renders at a fixed legible width.
- Use **Copy source** on a card, or open **Source** to copy each panel as a separate Mermaid graph. The header action
  **Download Mermaid sources** writes a Markdown file with one fenced block per graph.
- The in-app render waits for webfonts before measuring labels; keep that behaviour if the blueprint is moved or refactored.

## Implementation checklist derived from the flows

1. Model the attempt state machine explicitly and make transitions atomic and idempotent.
2. Snapshot the test and question versions at attempt start; never read the live bank for an active attempt.
3. Keep timers, scoring, release policy and answer keys on the server.
4. Persist integrity events and policy decisions as append-only records with reviewer identity.
5. Apply thresholds only to new attempts; changes during a live exam require an audited admin action.
6. Enforce object-level and function-level authorisation on every read, write, export and download.
7. Make report/export access follow the same release policy as the student result page.
8. Verify the security architecture and attempt-abuse cases in an authorised penetration test before launch.
