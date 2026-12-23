# Eduzo Homework — Full Stack Assignment

A mini **Homework** platform built with **TypeScript**, **Node.js**, **PostgreSQL**, **GraphQL Yoga**, **Drizzle ORM**, and **Next.js (App Router)** in a `pnpm` monorepo.

Teachers assign questions to their classes, students complete them (single locked attempt per question), and teachers/admins track completion bars, student scores, and export CSV results.

---

## Quick Start

### Option 1: Docker Compose (recommended)

```bash
git clone https://github.com/PotatoTummy/homework-assignment.git
cd homework-assignment
docker compose up --build
```

This starts:
- **PostgreSQL 16** on `localhost:5432`
- **GraphQL API** on `http://localhost:4000/graphql` (automatically runs migrations and idempotent seeding on startup)
- **Next.js Web App** on `http://localhost:3000`

### Option 2: Local Development (without Docker)

Prerequisites: **Node.js 22+**, **pnpm**, and a running **PostgreSQL 14+** instance.

```bash
cp .env.example .env
pnpm install

# Create DBs if needed (example):
# createdb eduzo
# createdb eduzo_test

pnpm db:migrate
pnpm db:seed
pnpm dev
```

Run checks and tests:

```bash
pnpm lint
pnpm typecheck
pnpm test       # Requires TEST_DATABASE_URL (defaults to local eduzo_test DB)
pnpm build
```

---

## Seeded Demo Accounts

All seeded users share the password: **`Password123!`**

| Institute | Role | Email | Class |
| :--- | :--- | :--- | :--- |
| Northstar Academy | Admin | `admin@northstar.edu` | All institute classes (read-only UI) |
| Northstar Academy | Teacher | `teacher1@northstar.edu` | Grade 5 - Alpha |
| Northstar Academy | Teacher | `teacher2@northstar.edu` | Grade 6 - Beta |
| Northstar Academy | Student | `student1.1@northstar.edu` … `student1.5@northstar.edu` | Grade 5 - Alpha |
| Northstar Academy | Student | `student2.1@northstar.edu` … `student2.5@northstar.edu` | Grade 6 - Beta |
| Riverbend School | Admin | `admin@riverbend.edu` | All institute classes (read-only UI) |
| Riverbend School | Teacher | `teacher1@riverbend.edu` | Grade 5 - River |
| Riverbend School | Teacher | `teacher2@riverbend.edu` | Grade 6 - Crest |
| Riverbend School | Student | `student1.1@riverbend.edu` … `student1.5@riverbend.edu` | Grade 5 - River |
| Riverbend School | Student | `student2.1@riverbend.edu` … `student2.5@riverbend.edu` | Grade 6 - Crest |

Each institute is also seeded with **20 questions** and sample homework assignments (including an overdue quiz and partial/completed attempts so dashboards are immediately populated).

---

## GraphQL API & Endpoints

- `POST http://localhost:4000/graphql` — GraphQL endpoint
- `GET  http://localhost:4000/api/homework/:id/results.csv` — CSV results export (Bearer JWT required, same RBAC/tenant isolation as `homeworkResults`, formula-injection neutralized)
- `GET  http://localhost:4000/health` — Health check

### Core Operations
- `login(email, password)` → returns short-lived JWT `accessToken` + sets `HttpOnly` rotating refresh token cookie (`eduzo_refresh`)
- `refreshToken` → rotates refresh cookie and returns new access token (with token-family reuse detection)
- `logout` → revokes refresh token family and clears cookie
- `createHomework(classId, title, dueAt, questionIds)` → teachers only, own classes only, institute-scoped questions only
- `myHomework(page, pageSize)` → students only, newest first, status `NOT_STARTED | DONE | OVERDUE`
- `submitAttempt(homeworkId, questionId, correct)` → students only, own homework only, question must belong to homework, **locked to one attempt**
- `homeworkResults(homeworkId, page, pageSize)` → teachers (own classes) & admins (whole institute)

### Supporting Operations (for the UI)
- `me`, `classes(page, pageSize)`, `questions(page, pageSize)`, `homeworkList(page, pageSize)`, `homework(id)`

All list queries use offset pagination (`page`, `pageSize` → `items`, `totalCount`, `page`, `pageSize`, `totalPages`, `hasNextPage`, `hasPreviousPage`).

---

## Quality, Tests & UX

- **9 automated integration tests** (`api/tests/api.test.ts`, Vitest against real PostgreSQL): login + `HttpOnly` cookie, invalid credentials, refresh token rotation + family reuse revocation, **cross-institute isolation (GraphQL + CSV 403)**, same-institute cross-teacher block, cross-institute question rejection, admin scoping, student authorization, and full lifecycle (newest-first ordering, `NOT_STARTED` / `DONE` / `OVERDUE`, single locked attempt, scoring, pagination, CSV export).
- **Usability & loading states:** Shape-matching skeleton loaders (`AppShellSkeleton`, card grids, tables, forms, question runner), dimmed keep-previous-data pagination transitions (no layout jump), empty states, retryable error states, and a one-question-at-a-time student quiz stepper with color-coded progress pills and auto-resume.
- **Zero-noise auth UX:** Unauthenticated visits to `/login` check a non-sensitive boolean hint (`eduzo_session_hint`) before calling `refreshToken` so no spurious `401` appears in DevTools; access tokens remain strictly in memory and refresh tokens in `HttpOnly` cookies.

---

## Assumptions & Design Choices

1. **Stack:** `pnpm` workspaces, **GraphQL Yoga** (lightweight, web-standard `Request`/`Response`), **Drizzle ORM** (transparent SQL, generated migrations), **Next.js App Router** + **Tailwind CSS**.
2. **Password hashing:** Node's built-in `crypto.scrypt` with per-user random salt and `crypto.timingSafeEqual` — avoids native C++ addon build issues across platforms/Docker while remaining memory-hard.
3. **Refresh tokens with rotation (Bonus):**
   - Access tokens are short-lived (15 min) HS256 JWTs stored **only in React memory** (never `localStorage`).
   - Refresh tokens are opaque random tokens stored **hashed (SHA-256)** in PostgreSQL with a `family_id`, delivered via an `HttpOnly`, `SameSite=Lax` cookie.
   - Replaying an already-rotated token triggers **reuse detection** and revokes the entire token family.
4. **Status enum (`NOT_STARTED | DONE | OVERDUE`):**
   - `DONE` when `answeredCount >= totalQuestions` (even if completed late; `answeredAt` is stored for auditability).
   - `OVERDUE` when incomplete and `now > dueAt`.
   - `NOT_STARTED` when incomplete and still before `dueAt` (with `answeredCount / totalQuestions` displayed so partial progress is still visible).
5. **Score %:** `Math.round((correctCount / totalQuestions) * 100)` so answering 1/5 right is `20%`, not `100%`.
6. **Single locked attempt (anti-cheat):** Enforced at both the service layer and PostgreSQL via a unique index on `(homework_id, student_id, question_id)`. Re-submitting returns `CONFLICT`.
7. **One class per student:** Modeled via nullable `users.class_id` for simplicity inside the 4–5h scope.
8. **Admin UI:** Reuses the teacher homework list and results views in read-only mode (admins cannot create homework).
9. **Client-supplied `correct: Boolean` trade-off:** The assignment spec defines `submitAttempt(homeworkId, questionId, correct)`. To let the student web page genuinely play questions under that contract, `homework(id)` returns `correctAnswer` to the client. In production, grading should move strictly server-side (`submitAnswer(homeworkId, questionId, selectedChoice)`).
10. **Strict multi-tenant isolation:** Every query/mutation validates `institute_id` and role ownership (`teacher_id` for teachers, `class_id` for students).

---

## Anti-Cheat & Screenshot Protection Note

We intentionally did **not** add brittle browser-side "screenshot blocking" hacks (such as disabling right-click or blurring on focus loss):

- **Why:** Web browsers cannot prevent OS-level screenshots, hardware capture, or phone photos of a screen. Client-side JS blockers create false confidence and hurt accessibility (e.g., breaking screen readers or multi-window workflows).
- **Recommended production anti-cheat & screenshot mitigations:**
  - **Native / Unity apps:** Use Android `FLAG_SECURE` and iOS screen-capture detection events (`UIScreen.isCaptured`) where OS-level protection actually works.
  - **Server-side integrity:** Grade answers on the server (never return `correctAnswer` or trust client `correct`), randomize question & option order per student, enforce per-homework time limits, and record tab-visibility/focus-loss events as *telemetry* for teachers rather than auto-failing students.
  - **Deterrence:** Subtle dynamic watermarks (student name/email/ID) inside high-stakes assessment views.

---

## Bonus: How a Unity Game Should Call `submitAttempt` Safely

Classroom tablets/PCs running a Unity client are **untrusted devices** — binaries can be inspected, traffic proxied, and payloads replayed. To call `submitAttempt` safely:

1. **Authenticate via short-lived scoped tokens:** Have the student sign in via a device code / classroom PIN / OAuth PKCE flow to receive a short-lived game access token (keep refresh tokens in OS secure storage — Keychain/Keystore, never `PlayerPrefs`).
2. **Never trust client-evaluated `correct` in production:** Prefer sending `selectedChoice` (or signed gameplay event telemetry) so the server grades against the authoritative answer key.
3. **Gameplay session & replay protection:** Start a server-side `attemptSession` (`POST /sessions`) returning a random `sessionId`, `questionOrder`, and per-question `nonce`. Require the `nonce` + idempotency key on submission so intercepted requests cannot be replayed or forged out of order.
4. **Transport & integrity hardening:** Enforce TLS 1.2+ (optional certificate pinning if managed carefully with rotation), strict rate limits per student/IP, and server-side timing checks (flag impossibly fast completion times).
5. **Offline classroom resilience:** Queue signed attempt envelopes locally with client timestamps + idempotency keys and flush with exponential backoff when Wi-Fi reconnects.

---

## What I'd Do Next With More Time

- **Server-side grading:** Replace `submitAttempt(..., correct)` with `submitAnswer(..., answer)` and strip `correctAnswer` from student GraphQL payloads.
- **N+1 query optimization:** Batch `buildHomeworkSummary` / `listClasses` counts using SQL `GROUP BY` aggregates or DataLoader (currently uses per-row parallel queries, fine for small pages).
- **Many-to-many enrollments:** Introduce `class_students` and `class_teachers` join tables to support co-teaching and students enrolled in multiple classes.
- **GraphQL Codegen & strict CSP:** Generate end-to-end TypeScript types from the GraphQL schema for `web/`, add Playwright E2E tests, and configure strict security headers + rate limiting.
- **Observability:** Structured JSON logging (pino), request IDs, and error tracking (e.g., Sentry).

---

## Bonus Features Included

- Refresh tokens with rotation and family reuse detection (`HttpOnly` cookie + in-memory access token)
- CSV export of homework results (`GET /api/homework/:id/results.csv`) with formula-injection protection
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) running lint, typecheck, integration tests against Postgres, and builds
- Unity `submitAttempt` security note & screenshot protection guidance (above)

---

## Time Spent

Approximately **4.5–5 hours** (core setup, database/API, web UI, tests, Docker, CI, and documentation).

---

## Where AI Tools Were Used

This project was developed with assistance from an AI coding agent (**Antigravity / Gemini**):
- **Planning & analysis:** Breaking down the PDF specification into schema, API contract, authorization matrix, and edge-case assumptions.
- **Scaffolding & boilerplate:** Monorepo setup (`pnpm` workspaces, TypeScript, ESLint, Drizzle configs, Dockerfiles, GitHub Actions YAML).
- **Implementation & tests:** Drafting the Drizzle schema, seed script, auth/refresh-rotation helpers, GraphQL Yoga API, Next.js App Router pages, Vitest integration tests, and documentation — all reviewed and structured for clarity and walkthrough readiness.
