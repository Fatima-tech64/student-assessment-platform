# Phase 5 and 6 — Tests, snapshots, assignments and scheduling

This document records the test-builder snapshot layer (Phase 5) and the assignment/scheduling backend (Phase 6). Both
are complete on the API and covered by integration tests. The Admin Tests, Test Builder, Assignments and student
dashboard screens still render demo state; wiring them is the next UI integration step.

## Data model

```text
Question ── Test (working draft)
              └── TestVersion (immutable published snapshot)

TestVersion ── Assignment ── Student (User)
                    └──────── Batch (optional grouping)
                    └──────── Notification (reminders)
                    └──────── AuditLog entries
```

- `Test` holds the editable draft: basics, rules and the manual or random question selection.
- `TestVersion` holds a frozen snapshot of the resolved questions, options, marks, rules and shuffle seed.
- `Assignment` is created per student even when the admin targets a batch, so extensions and extra attempts always
  apply to one person. The test version is pinned at assignment time.
- `AuditLog` records actor, action, entity, reason, metadata and request id.
- `Notification` supports student reminders and extension notices.

## Test rules

Tests store:

- duration, pass percentage, negative marking;
- question and option shuffling;
- free or sequential navigation;
- attempts allowed;
- result release and leaderboard release;
- fullscreen/tab limits and the integrity action;
- late policy and penalty percentage.

Defaults are applied by the model. Publishing resolves all rules into the snapshot, so later admin policy changes cannot
change an already-published version.

## Question selection

Manual:

```json
{
  "mode": "manual",
  "questionIds": ["..."]
}
```

Random pools:

```json
{
  "mode": "random",
  "pools": [
    {
      "courseId": "...",
      "subjectId": "...",
      "topicId": "...",
      "levelId": "...",
      "type": "single_choice",
      "count": 5
    }
  ]
}
```

Every filter is optional except `count`. Pools are resolved at publish time, de-duplicated across pools and stored in
the snapshot. The snapshot seed makes the selection and shuffle order reproducible. If a pool cannot supply its count,
publishing fails with a clear error and no version is written.

## Publishing

`POST /api/v1/admin/tests/:id/publish`:

1. Validates the draft and resolves manual or random questions.
2. Shuffles questions and options when configured.
3. Remaps correct-answer indexes to the shuffled option order.
4. Calculates total and pass marks.
5. Creates the next immutable `TestVersion`.
6. Marks the test published and records a `test.published` audit entry with the seed and version.

Published tests cannot be edited. Use `unpublish` (only when no assignments exist) or `duplicate` to create a new
draft. Question edits create a new `QuestionVersion` for the bank but never change an existing test snapshot.

Admin preview is restricted to `/api/v1/admin/tests/:id/preview`; it returns answer keys and explanations and is never
available to students.

## Assignments

Admin creation accepts exactly one target:

- `studentId` for one student;
- `studentIds` for selected students;
- `batchId` for the current active members of a batch.

Other fields:

- `startsAt`, `endsAt` and optional `dueAt`;
- optional `attemptsAllowed` (default from the test);
- optional late-policy, penalty and result-release overrides.

The server stores the published-version policy on the assignment, so later test edits cannot affect it. Re-assigning
the same test to the same student is skipped when active; a cancelled assignment is reopened with the new window.

### Status and startability

The API computes values from server time:

- `phase`: `upcoming`, `open`, `closed` or `cancelled`;
- `status`: `Not Started`, `Expired` or `Cancelled`;
- `canStart`: true only while open and with an attempt allowance remaining;
- `effectiveAttemptsAllowed`: base attempts plus extra attempts.

Attempt-derived statuses (`In Progress`, `Submitted`, `Auto-Submitted`) are supplied by the Phase 7 attempt engine;
`Evaluated` arrives with Phase 9 scoring.

### Adjustments and audit

- Extra attempts require `attempts` and `reason`.
- Extensions require `minutes` and `reason`; the window and due date move forward.
- Cancellation requires a reason.
- Every action writes an `AuditLog` entry with the actor, reason and metadata.
- Extensions are returned to the student as a visible extension list.
- Cancelled assignments disappear from the student assignment list.

### Reminders

`POST /api/v1/admin/assignments/:id/remind` creates a student notification with a daily dedupe key. Sending the same
reminder twice in one day returns `alreadySent: true` instead of duplicating it. Extensions can also create a
notification when `notify` is not false.

## Student APIs

- `GET /api/v1/student/assignments` returns only the authenticated student's assignments. `scope` can be `open`,
  `upcoming`, `past` or `all`.
- `GET /api/v1/student/assignments/:id` returns instructions and policy for an owned assignment.
- `GET /api/v1/student/notifications` and the mark-read routes return only the authenticated student's notifications.
- Student responses never include questions, answer keys, explanations or another student's records.

## Calendar and filters

- `GET /api/v1/admin/assignments` filters by test, student, batch, phase, status, text and date range.
- `GET /api/v1/admin/assignments/calendar?from=&to=` returns assignment windows for scheduling views.
- `GET /api/v1/admin/audit?entityType=&entityId=&action=` returns the audit trail with actor details.

## Demo seed

`npm run seed:api` and `npm run dev:demo` now also create:

- a published `CEH v13 · Recon & Scanning Diagnostic` test from the five demo cyber security questions;
- version 1 with shuffled options;
- a live assignment for the demo student in `CEH-04` for the next 14 days.

The seed is idempotent: an existing test is reused and an existing assignment has its window refreshed.

## Verification

```bash
npm run test:api   # 45 tests: 17 auth + 14 academic/question + 14 tests/assignments
npm run build
```

The Phase 5/6 suite checks:

- publish gate rejection for empty and impossible tests;
- immutable snapshots after later question edits;
- manual selection, random pools, option shuffling and stored seeds;
- stable published previews and version history;
- Student rejection on Admin preview and assignment routes;
- per-student and batch assignment creation, duplicate skips and filters;
- open, expired and cancelled phases plus `canStart`;
- extensions, extra attempts and audit entries;
- deduplicated reminders and student notification read state;
- calendar events and test-level audit history.

## Known limits

- Admin Tests, Test Builder, Assignments and the student dashboard still use demo state.
- Batch assignment covers the current active batch roster; later joiners must be assigned explicitly.
- Attempt-derived statuses and server-authoritative timing are supplied by the Phase 7 attempt engine; scoring and
  result release remain later phases.
- Unpublishing is blocked while any assignment exists, including cancelled ones, to preserve history.
- Reminders are stored in-app; email/push delivery is Phase 11.
- CSRF, object storage and long-term audit retention remain hardening phases.
