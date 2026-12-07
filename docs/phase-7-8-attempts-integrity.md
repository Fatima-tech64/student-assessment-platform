# Phase 7 and 8 — Attempt engine, integrity and review

This document records the server-authoritative attempt engine (Phase 7) and the integrity/audit layer (Phase 8). Both
are complete on the API and covered by integration tests. The student runner, attempt history and admin security
screens still render demo state; wiring them is the next UI integration step.

## Data model

```text
Assignment ── Attempt (one in-progress per assignment/student)
                 ├── answers and flags
                 ├── frozen policy and per-attempt question/option order
                 └── IntegrityEvent (append-only)
                        └── review decision on Attempt + AuditLog
```

- `Attempt` pins the assignment, test and `TestVersion`, plus server start/expiry times and the rules snapshot.
- `IntegrityEvent` stores type, group, server/client timestamps, metadata, counts after the event and the applied policy
  action. There is no update or delete route.
- Review decisions and reviewer identity are stored on the attempt and mirrored to `AuditLog`.

## Start and resume

`POST /api/v1/student/assignments/:id/start`:

1. Verifies the assignment belongs to the signed-in student and is not cancelled.
2. Verifies the test is published and the server time is inside the assignment window.
3. Returns the existing in-progress attempt when one exists, including after refresh or reconnect.
4. Finalises and auto-submits an expired in-progress attempt before checking limits.
5. Checks the base attempt count plus extra attempts.
6. Creates an attempt with the published snapshot, frozen policy, server `startedAt`/`expiresAt`, a stored seed and a
   per-attempt question/option order.
7. Sets the assignment's in-progress lock.

A partial unique index on `{assignment, student}` for `status: "in_progress"` prevents concurrent sessions. If two
starts race, the loser loads and returns the winner's attempt.

`expiresAt` is the earlier of the server start plus the test duration and the assignment window end. Remaining time is
always derived from the server clock; client clocks are never trusted.

## Answer autosave and resume

`PATCH /api/v1/student/attempts/:id/answers` accepts partial answers:

```json
{
  "answers": [
    { "questionId": "...", "selected": [1], "text": "" }
  ],
  "flagged": ["..."],
  "idempotencyKey": "save-0004"
}
```

Validation:

- only questions in the attempt's frozen order are accepted;
- selected indexes must match the presented options;
- single-choice and true/false allow at most one selection;
- short answers accept text only;
- repeated requests with the same idempotency key return the saved state without another write.

The attempt stores `lastSavedAt`, `answeredCount` and answers in the attempt's presented option order. `GET
/api/v1/student/attempts/:id` restores the attempt, answers, flags and server countdown. No correct answers,
explanations or answer text (for choice questions) are returned.

## Submission

`POST /api/v1/student/attempts/:id/submit`:

- if the attempt is already submitted or auto-submitted, returns the existing attempt without creating a duplicate;
- if the deadline has passed, finalises as `auto_submitted` with reason `time_expired`;
- otherwise finalises as `submitted` with reason `student_submitted`;
- increments the assignment's `attemptsUsed` exactly once and clears the in-progress lock;
- writes an `attempt.submitted` or `attempt.auto_submitted` audit entry.

Attempt statuses are `in_progress`, `submitted` and `auto_submitted`. Assignment status reflects `In Progress`,
`Submitted` or `Auto-Submitted`; `Evaluated` is added in Phase 9.

Expired attempts are finalised immediately when read, swept when attempt lists are loaded, and swept every 60 seconds by
the API process. A production deployment should move this sweep to a dedicated job queue for multiple instances.

## Integrity events

`POST /api/v1/student/attempts/:id/integrity` accepts:

- `fullscreen_exit`
- `visibility_change`
- `focus_loss`
- `copy`, `paste`, `cut`
- `context_menu`
- `keyboard_shortcut`
- `other`

Fullscreen events count against `fullscreenLimit`; visibility and focus events count against `tabLimit`; other signals
are recorded without consuming those thresholds. Each event stores server time, optional client time, metadata and the
resulting counts.

Signal detection, fullscreen requests and browser event capture remain client responsibilities. The API provides durable
logging, threshold evaluation and policy enforcement; it does not claim to prevent second devices or OS-level cheating.

## Threshold policies

The frozen test policy supports:

| Action | Behaviour |
|---|---|
| `warn` | Record the event; flag the attempt as warned but keep it in progress |
| `auto_submit` | Auto-submit when the fullscreen or tab limit is reached |
| `auto_submit_after_exceed` | Warn on reaching the limit; auto-submit only after it is exceeded |
| `flag` | Mark the attempt as flagged and place it in the review queue |

`auto_submit` and `flag` set `reviewRequired`; flagged and auto-submitted attempts remain visible in the admin queue.
Policy changes only affect new attempts because each attempt stores its own policy snapshot.

## Admin review

- `GET /api/v1/admin/attempts` lists attempts with test, student, status and review filters.
- `GET /api/v1/admin/attempts/:id` returns the attempt and its event timeline.
- `GET /api/v1/admin/attempts/:id/integrity` returns the timeline and current counts.
- `GET /api/v1/admin/integrity/review` returns attempts waiting for review.
- `PATCH /api/v1/admin/attempts/:id/review` records `cleared` or `confirmed`, a required reason, reviewer and time.
- Review decisions append an `integrity.reviewed` audit entry.

## Student safety

- Every student route filters by the authenticated student id.
- Admin-only attempt, integrity and review routes reject Student sessions.
- Attempts never expose `correct`, `explanation` or `answerText` for choice questions.
- Another student cannot start or read an assignment or attempt by changing the URL.

## Verification

```bash
npm run test:api   # 58 tests: 17 auth + 14 academic/question + 14 tests/assignments + 13 attempts/integrity
npm run build
```

The Phase 7/8 suite checks:

- start, resume and server countdown values;
- answer save idempotency, restore and ownership boundaries;
- duplicate submission idempotency and attempt-limit exhaustion;
- expiry auto-submission with the latest saved answers;
- concurrent start locking;
- no answer-key leakage;
- fullscreen/tab event logging and admin timelines;
- warn, auto-submit, after-exceed and flag policies;
- review queue visibility, reviewer identity, audit entries and re-review rejection.

## Known limits

- The student runner, attempt history and admin security screens still use demo state.
- Navigation policy is stored on the attempt and returned to the client; the current API does not block answering
  ahead in sequential mode.
- Expiry submission uses lazy finalisation, list-triggered sweeps and a 60-second in-process interval; production
  should move the sweep to a job queue.
- Fullscreen requests and event detection are client responsibilities.
- Scoring, result release and `Evaluated` status belong to Phase 9.
- Email/push delivery, CSRF hardening and long-term audit retention remain later phases.
