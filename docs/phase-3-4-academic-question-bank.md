# Phase 3 and 4 — Academic structure and question bank

This document records the implementation of the academic data layer (Phase 3) and the question bank (Phase 4). Both
phases are complete on the API and covered by integration tests. The Admin Students, Batches and Question Bank screens
still use demo state; connecting them is the next UI integration step.

## Data model

```text
Institute
  ├── Course ── Subject ── Topic
  ├── Level
  ├── Batch (belongs to a Course, optional mentor)
  └── StudentProfile (one per Student user, optional Course + one active Batch)

Question ── QuestionVersion (immutable snapshots)
         └── MediaAsset (private file reference)
```

- `Course`, `Subject`, `Topic`, `Level` and `Batch` use unique codes within their parent scope.
- `StudentProfile` is linked one-to-one to a `User` with role `student`. There is no separate `Enrollment` model: a
  profile holds the student's course and current batch.
- `Question` carries the working copy; `QuestionVersion` stores a frozen `snapshot` for every creation or edit.
- `MediaAsset` stores metadata only. Files live under `UPLOAD_DIR` (default `private/uploads`) and are never served
  statically.

## API surface

All Admin routes require an authenticated Admin session under `/api/v1/admin`. The student-owned profile is
`GET /api/v1/student/profile`.

### Academic structure

| Method | Route |
|---|---|
| GET | `/api/v1/admin/academic/options` |
| GET / POST | `/api/v1/admin/academic/courses` |
| PATCH | `/api/v1/admin/academic/courses/:id` |
| GET / POST | `/api/v1/admin/academic/subjects` |
| PATCH | `/api/v1/admin/academic/subjects/:id` |
| GET / POST | `/api/v1/admin/academic/topics` |
| PATCH | `/api/v1/admin/academic/topics/:id` |
| GET / POST | `/api/v1/admin/academic/levels` |
| PATCH | `/api/v1/admin/academic/levels/:id` |
| GET / POST | `/api/v1/admin/academic/batches` |
| PATCH | `/api/v1/admin/academic/batches/:id` |
| GET | `/api/v1/admin/academic/batches/:id/roster` |

`academic/options` returns the active course, subject, topic, level and batch lists in one request for form selectors.
Batch listings include a live `studentCount`.

### Students

| Method | Route | Notes |
|---|---|---|
| GET | `/api/v1/admin/students` | `q`, `status`, `courseId`, `batchId`, `page`, `limit` |
| POST | `/api/v1/admin/students` | Creates the Student user and profile atomically; defaults to `invited` |
| GET | `/api/v1/admin/students/:id` | Student detail by user ID |
| PATCH | `/api/v1/admin/students/:id` | Updates account, profile and batch assignment |
| POST | `/api/v1/admin/students/:id/deactivate` | Sets status to `inactive` and revokes all sessions |
| POST | `/api/v1/admin/students/:id/reactivate` | Restores `active` status |
| POST | `/api/v1/admin/students/:id/revoke-sessions` | Revokes sessions without changing status |
| POST | `/api/v1/admin/students/:id/reset-password` | Creates a single-use reset token |
| GET | `/api/v1/admin/students/import/template` | CSV template |
| POST | `/api/v1/admin/students/import` | Multipart `file` or `csv` body field |
| GET | `/api/v1/admin/students/export` | CSV download |
| GET | `/api/v1/student/profile` | Signed-in student's own profile |

CSV import columns:

```text
name,email,studentId,phone,courseCode,batchCode,guardianName,guardianPhone
```

Rows are validated independently. A bad row is skipped and reported; valid rows are created in the same request.
Course and batch codes are resolved server-side and the batch must belong to the course.

### Question bank

| Method | Route | Notes |
|---|---|---|
| GET | `/api/v1/admin/questions` | `q`, `status`, `courseId`, `subjectId`, `topicId`, `levelId`, `type`, `page`, `limit` |
| POST | `/api/v1/admin/questions` | Creates version 1 |
| GET | `/api/v1/admin/questions/:id` | Detail, answer key and media list |
| PATCH | `/api/v1/admin/questions/:id` | Creates a new immutable version |
| POST | `/api/v1/admin/questions/:id/duplicate` | New draft with “(copy)” suffix |
| PATCH | `/api/v1/admin/questions/:id/status` | `draft`, `published`, `archived` |
| GET | `/api/v1/admin/questions/:id/versions` | Version history with snapshots |
| GET | `/api/v1/admin/questions/import/template` | CSV template |
| POST | `/api/v1/admin/questions/import` | Multipart `file` or `csv` body field |
| POST | `/api/v1/admin/questions/:id/media` | PNG, JPEG or WebP via multipart `file` |
| GET | `/api/v1/admin/questions/:id/media/:mediaId` | Authorised inline download |
| DELETE | `/api/v1/admin/questions/:id/media/:mediaId` | Removes record and file |

Question types: `single_choice`, `multiple_select`, `true_false` and `short_answer`.

Validation is server-side:

- Single choice needs at least two options and exactly one correct index.
- Multiple select needs at least two options and at least one correct index.
- True/false forces `True` / `False` options and one correct index.
- Short answer clears options and stores `answerText`.
- Marks must be greater than zero; negative marks are never below zero.
- Taxonomy must resolve to an active course → subject → topic chain and an active level.

Answer keys, explanations and media are never returned by student-facing routes. Only Admin question routes include
them.

## Versioning

Every creation writes version 1. Every edit increments `version` and writes a new `QuestionVersion` snapshot of the
question content and taxonomy. Duplicates start at version 1 with reason `Question duplicated`. The working question can
change, but historical snapshots remain immutable for future test publishing (Phase 5).

## Private media

- Uploads use memory storage and a `MAX_UPLOAD_MB` limit (default 5 MB).
- The file signature is checked with `file-type`; only PNG, JPEG and WebP are accepted.
- Files are written under `UPLOAD_DIR/questions` with random UUID names.
- Downloads require an Admin session and verify that the asset belongs to the requested question.
- Deletion removes both the database record and the file.
- `UPLOAD_DIR` should be a private volume in deployment, not a public directory.

## CSV import

Both importers use `csv-parse`, trim headers and values, allow relaxed column counts and report errors by line number.
Exports use quoted cells and prefix formula-leading values to prevent spreadsheet injection.

Question CSV columns:

```text
courseCode,subjectCode,topicCode,levelCode,type,text,optionA,optionB,optionC,optionD,correct,negativeMarks,explanation,tags
```

`correct` accepts option letters (`A`–`F`) or 1-based numbers for choice questions, and `true`/`false` (or `A`/`B`) for
true/false. Duplicate question text within a course is skipped.

## Demo seed

`npm run seed:api` and `npm run dev:demo` seed:

- institute `SUNRISE` and academic year `2026–27`;
- Admin `priya.nair@sunrisecybersec.in` and Student `aarav.mehta@student.sunrisecybersec.in`;
- courses `PHY`, `CHEM`, `MATH`;
- subjects `PHY-KIN`, `PHY-MOT`, `PHY-PRO`, `CHEM-FOUND`;
- topics `KIN`, `GRAPH`, `LAW`, `PROJ`, `ATOM`;
- levels `BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `LEVEL2`;
- batch `CEH-04` with the demo student assigned;
- five demo questions across all four question types, each with a version 1 snapshot.

Demo password for both users: `Sunrise@2026`. `DEMO_MODE=true` bypasses Admin TOTP in development only.

## Verification

```bash
npm run test:api   # 31 tests: 17 auth + 14 academic/question
npm run build      # frontend production build
```

The Phase 3/4 integration suite checks:

- seeded academic options and profile;
- course, subject, topic, level and batch creation;
- Student access rejection on Admin academic routes;
- student listing, filtering and creation;
- profile updates and student-owned profile access;
- deactivation with session revocation and reactivation;
- CSV import row validation and export formula protection;
- seeded questions with Admin-only answer keys;
- version 1 creation and immutable version 2 after an edit;
- duplicate and archive behaviour;
- question CSV import with bad-taxonomy reporting;
- private media upload, authorised download and student rejection.

## Known limits

- Admin UI wiring for Students, Batches and Question Bank is pending.
- No bulk student edit or permanent delete; deactivate/reactivate is the supported lifecycle.
- Question restore is represented by returning an archived question to draft/published, not a dedicated restore route.
- Reset tokens are returned as `devResetToken` outside production; email delivery is Phase 11.
- CSRF protection, audit entries and object storage are later hardening phases.
