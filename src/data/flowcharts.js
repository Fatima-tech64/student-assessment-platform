export const diagrams = [
  {
    id: 'platform-map',
    number: '01',
    title: 'Platform map',
    subtitle: 'React clients, Express API, domain services and data stores',
    tag: 'Architecture',
    description:
      'A single API boundary keeps role checks, validation and audit logging consistent for both portals. The admin workspace and student portal share the design system but never share permissions.',
    source: `flowchart LR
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
    USERS["Students & levels"]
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
  classDef client fill:#E9F1ED,stroke:#013F48,color:#0C3037
  classDef edge fill:#F6F9F8,stroke:#D5E0DC,color:#0C3037
  classDef domain fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  classDef data fill:#ECF2EF,stroke:#D5E0DC,color:#0C3037
  class A,S client
  class W,API,AUTH edge
  class USERS,BANK,BUILDER,ENGINE,INTEGRITY,REPORTS domain
  class DB,FILES,MAIL data`,
  },
  {
    id: 'admin-lifecycle',
    number: '02',
    title: 'Admin test lifecycle',
    subtitle: 'From signed-in administrator to released results',
    tag: 'Admin flow',
    description:
      'The five-step builder is a validation gate, not just a visual wizard. A test cannot be scheduled until basics, question selection and audience rules pass. Publishing freezes the question set for every attempt.',
    panels: [
      {
        label: 'Panel 1 · Author and validate',
        source: `flowchart TD
  A["Admin signs in<br/>MFA + RBAC"] --> B["Create or edit test"]
  B --> C["Five-step builder<br/>1 Basics · 2 Questions · 3 Rules<br/>4 Assign · 5 Review & publish"]
  C --> D{{"Validation passes?"}}
  D --> C
  D --> E["Scheduled test<br/>attempt snapshot fixed"]
  classDef step fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  classDef gate fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  class C step
  class D gate`,
      },
      {
        label: 'Panel 2 · Run, evaluate and release',
        source: `flowchart TD
  F["Window opens<br/>server creates attempts"] --> G["Live test<br/>fixed snapshot + server timer"]
  G --> H["Monitor submissions<br/>window closes · force-submit incomplete"]
  H --> I["Evaluate and release<br/>objective + manual review · release policy"]
  I --> J["Leaderboard<br/>if enabled"]
  I --> K["Reports, exports<br/>and audit trail"]
  J --> K
  classDef live fill:#F6F9F8,stroke:#D5E0DC,color:#0C3037
  classDef gate fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  classDef step fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  class G,H live
  class I gate
  class J,K step`,
      },
    ],
  },
  {
    id: 'student-attempt',
    number: '03',
    title: 'Student attempt lifecycle',
    subtitle: 'Instructions, acknowledgement, resilient attempt and release',
    tag: 'Student flow',
    description:
      'The student sees the rules before starting and acknowledges them explicitly. The server creates the attempt snapshot and owns the timer. Answers autosave; submission is idempotent and safe to retry.',
    panels: [
      {
        label: 'Panel 1 · Access and attempt',
        source: `flowchart TD
  A["Student signs in"] --> B["Dashboard lists<br/>assigned tests"]
  B --> C["Instructions and rules<br/>duration · sections · conduct"]
  C --> D{{"Within window and<br/>attempt allowed?<br/>No → expired"}}
  D --> F["Attempt snapshot<br/>server timer starts"]
  F --> G["Answer questions<br/>autosave · integrity events logged"]
  G --> I{{"Submitted or<br/>time ended?"}}
  I --> F
  I --> J["Idempotent submission<br/>saved answers"]
  classDef student fill:#E9F1ED,stroke:#013F48,color:#0C3037
  classDef gate fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  classDef secure fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  class A,B,C student
  class D,I gate
  class F,G,J secure`,
      },
      {
        label: 'Panel 2 · Score and release',
        source: `flowchart TD
  K["Score objective answers<br/>plus manual review queue"] --> L{{"Release policy met?"}}
  L --> M["Result pending<br/>student sees status"]
  L --> N["Result page<br/>score + topic breakdown"]
  N --> O["Leaderboard<br/>if enabled"]
  M --> O
  classDef gate fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  classDef result fill:#ECF2EF,stroke:#D5E0DC,color:#0C3037
  classDef secure fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  class L gate
  class K secure
  class M,N,O result`,
      },
    ],
  },
  {
    id: 'attempt-state',
    number: '04',
    title: 'Attempt state machine',
    subtitle: 'Canonical statuses used by both portals',
    tag: 'State',
    description:
      'Statuses are computed from server records. An expired window, a policy auto-submit and a student submit all create distinct, auditable outcomes. Evaluation never relies on browser-supplied scores.',
    source: `stateDiagram-v2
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
  Expired --> [*]`,
  },
  {
    id: 'integrity-policy',
    number: '05',
    title: 'Integrity policy flow',
    subtitle: 'Detect, normalise, apply thresholds and keep a review trail',
    tag: 'Integrity',
    description:
      'Each signal is recorded with test, attempt, actor and timestamp. Configured limits decide whether the student sees a warning, the attempt auto-submits, or the case waits for human review. The UI states clearly that these are signals, not proof.',
    panels: [
      {
        label: 'Panel 1 · Capture and normalise',
        source: `flowchart TD
  A["Browser signals<br/>visibility · fullscreen<br/>clipboard · shortcuts"] --> F["Event normaliser"]
  F --> G["Server timestamp<br/>+ attempt context"]
  G --> H["Append-only<br/>event log"]
  classDef signal fill:#E9F1ED,stroke:#013F48,color:#0C3037
  classDef store fill:#ECF2EF,stroke:#D5E0DC,color:#0C3037
  class A signal
  class F,G,H store`,
      },
      {
        label: 'Panel 2 · Threshold and review',
        source: `flowchart TD
  I{{"Configured<br/>threshold crossed?"}}
  I -- No --> J["Record only"]
  I -- Limit reached --> K["Student warning<br/>answers saved first"]
  I -- Limit exceeded --> L["Auto-submit<br/>or block action"]
  J --> M["Administrator review"]
  K --> M
  L --> M
  M --> N["Decision recorded<br/>reviewer + reason"]
  N --> O["Immutable audited<br/>timeline"]
  classDef gate fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  classDef action fill:#FEF3F2,stroke:#FECDCA,color:#B42318
  classDef review fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  classDef store fill:#ECF2EF,stroke:#D5E0DC,color:#0C3037
  class I gate
  class K,L action
  class J,M,N review
  class O store`,
      },
    ],
  },
  {
    id: 'security-architecture',
    number: '06',
    title: 'Security architecture',
    subtitle: 'Defence in depth around sessions, roles and records',
    tag: 'Security',
    layout: 'stack',
    description:
      'TLS, rate limits, secure cookies, server-side RBAC, validation and append-only audit logs form the baseline. Secrets never reach the browser. Answer keys are excluded from student API responses.',
    panels: [
      {
        label: 'Panel 1 · Edge and access',
        source: `flowchart TD
  U["Administrator / student"] -->|"HTTPS · TLS 1.3"| W["WAF and rate limiting"]
  W --> API["Express API<br/>schema validation"]
  API --> S["Session and role checks<br/>HttpOnly cookies · rotation · idle lock<br/>server-side RBAC"]
  S --> D["Domain services<br/>minimum necessary data"]
  classDef edge fill:#F6F9F8,stroke:#D5E0DC,color:#0C3037
  classDef auth fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  classDef guard fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  class W,API edge
  class S auth
  class U,D guard`,
      },
      {
        label: 'Panel 2 · Stores and oversight',
        source: `flowchart TD
  P["All API and domain events"] --> L["Audit and monitoring<br/>append-only log · alerts"]
  E["Domain services"] --> DB[("MongoDB<br/>encryption + backups")]
  E --> V["Secret manager<br/>keys and tokens"]
  E --> MAIL["Notification service<br/>no answer keys"]
  classDef data fill:#ECF2EF,stroke:#D5E0DC,color:#0C3037
  classDef guard fill:#E9F1ED,stroke:#A8CBC2,color:#135F58
  classDef auth fill:#FAF5E6,stroke:#E8D9AF,color:#7C5D0E
  class P,L auth
  class E guard
  class DB,V,MAIL data`,
      },
    ],
  },
  {
    id: 'data-model',
    number: '07',
    title: 'Core data relationships',
    subtitle: 'Versioned questions, immutable attempts and traceable results',
    tag: 'Data',
    description:
      'Question versions preserve historical questions. Attempts reference a fixed version, not the current bank record. Results and integrity events point back to the attempt so every report can be reconstructed.',
    source: `erDiagram
  LEVEL ||--o{ STUDENT : enrolls
  STUDENT ||--o{ ATTEMPT : takes
  TEST ||--o{ ASSIGNMENT : assigned_as
  LEVEL ||--o{ ASSIGNMENT : receives
  QUESTION ||--o{ QUESTION_VERSION : versions
  TEST ||--o{ TEST_QUESTION : snapshots
  QUESTION_VERSION ||--o{ TEST_QUESTION : referenced_by
  ATTEMPT ||--o{ ANSWER : contains
  ATTEMPT ||--o{ INTEGRITY_EVENT : logs
  ATTEMPT ||--|| RESULT : produces
  RESULT ||--o{ LEADERBOARD_ENTRY : ranks
  TEST ||--o{ ATTEMPT : instantiates`,
  },
  {
    id: 'build-roadmap',
    number: '08',
    title: 'Build roadmap',
    subtitle: 'Ten weeks from sign-off to hypercare',
    tag: 'Delivery',
    description:
      'Every phase ends with a demonstrable gate. Security hardening and UAT are not deferred to the end; load, backup and review workflows are tested before launch.',
    source: `gantt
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
  UAT and launch :d8, after d7, 7d`,
  },
]

export function getDiagramBlocks(diagram) {
  if (diagram.panels?.length) {
    return diagram.panels.map((panel) => ({ label: panel.label, source: panel.source }))
  }
  return [{ label: null, source: diagram.source || '' }]
}

export function getDiagramSource(diagram) {
  return getDiagramBlocks(diagram)
    .map((block) => (block.label ? `%% ${block.label}\n${block.source}` : block.source))
    .join('\n\n')
}

export const buildGates = [
  { week: 'Week 1', title: 'Discovery & UX sign-off', gate: 'Written UX + scope approval' },
  { week: 'Week 2', title: 'Foundation & security baseline', gate: 'Auth + RBAC tests pass' },
  { week: 'Weeks 3–4', title: 'Admin core', gate: 'Admin can publish a test end-to-end' },
  { week: 'Weeks 5–6', title: 'Student exam engine', gate: 'Attempt survives refresh and network loss' },
  { week: 'Week 7', title: 'Integrity & analytics', gate: 'Policy applied consistently + audited' },
  { week: 'Week 8', title: 'Reports & leaderboard', gate: 'Reports reconcile with raw scores' },
  { week: 'Week 9', title: 'Hardening & penetration test', gate: 'No open critical/high findings' },
  { week: 'Week 10', title: 'UAT & launch', gate: 'Signed UAT + go-live checklist' },
]
