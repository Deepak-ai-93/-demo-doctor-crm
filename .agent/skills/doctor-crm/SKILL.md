---
name: doctor-crm
description: Build and extend the Doctor CRM demo - a light-theme, interactive clinic CRM where doctors upload and manage leads/patients, schedule follow-ups, and assign tasks. Use ONLY for work in this project's CRM: frontend UI, SQLite schema, seed data, API routes, or CSV import flows.
---

# Doctor CRM Demo Skill

A project-only skill for building **Doctor CRM**, a demo CRM for a doctor/clinic.
Every session working on this project must follow the decisions below so the app
stays consistent, user-friendly, interactive, and light-themed.

## Product Scope

The doctor (primary user) can:

1. **Upload leads** - import from CSV (or add manually) and manage them in a pipeline.
2. **Manage patients** - create, view, edit, search, and convert leads to patients.
3. **Follow-ups** - schedule follow-ups against a lead or patient, mark done, and see overdue items.
4. **Task assignment** - create tasks, assign them to clinic staff/doctors, set priority and due dates, and update status.
5. **Dashboard** - see KPIs, today's follow-ups, overdue work, and recent activity at a glance.

Keep it demo-grade: no auth walls, SQLite for all data (local file in dev, hosted
Turso/libSQL in production on Vercel), seeded with realistic Indian demo data.

## Architecture (implemented - keep consistent)

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript, Tailwind CSS v4
  (`@tailwindcss/postcss`, tokens in `src/app/globals.css`), `lucide-react` icons.
- **Backend:** Next.js Route Handlers under `src/app/api/*` using
  `@libsql/client` (async SQLite). All data logic (async functions) lives in
  `src/lib/repo.ts`; client/schema/seed in `src/lib/db.ts`.
- **Database:** uses `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` when present
  (production on Vercel via Turso free plan; vars in `.env.local`, git-ignored);
  otherwise falls back to local `data/crm.sqlite` (git-ignored), or `/tmp` on
  Vercel without Turso. Schema + seed auto-run on first connection;
  `POST /api/demo/reset` wipes and reseeds with explicit ids. Live site:
  `https://demo-doctor-crm.vercel.app`.
- **UI:** Pages are client components under `src/app/` (`page.tsx`, `leads/`,
  `patients/`, `patients/[id]/`, `follow-ups/`, `tasks/`, `reports/`). The
  Reports page uses hand-built animated SVG charts (no chart library) backed
  by `GET /api/reports` (`getReportsData` in `src/lib/repo.ts`). Shared primitives in
  `src/components/ui.tsx`, toasts in `src/components/toast.tsx`, shell in
  `src/components/app-shell.tsx`, patient form in
  `src/components/patient-form-modal.tsx`. Client fetch helpers in `src/lib/api.ts`.
- **Fonts / brand:** Fraunces (display) + Plus Jakarta Sans (body) via
  `next/font/google`. Brand is "Topclues CRM"; primary user Dr. Anjali Deshmukh.
  Leads/patients carry `whatsapp` and `department`; lead sources include
  Website, Meta Lead Ads, Google Ads, WhatsApp, Instagram, Referral, Camp,
  Walk-in.
- **Scripts:** `npm run dev` (Next dev server, port 3000), `npm run build`,
  `npm run start`, `npm run typecheck`. No Docker, no ORM. Deploy with
  `vercel deploy --prod --yes` (project `demo-doctor-crm` is linked).

## Data Model

Read `references/data-model.md` before touching the schema or API.
Summary of tables: `staff`, `leads`, `patients`, `follow_ups`, `tasks`,
`activity_log`.

Rules:
- Use SQLite `INTEGER PRIMARY KEY AUTOINCREMENT` ids and `TEXT` ISO timestamps.
- Keep `leads` and `patients` separate; converting a lead copies it into
  `patients`, sets `leads.status = 'converted'`, and stores `converted_patient_id`.
- Every follow-up and task links to either a lead or a patient (nullable both,
  validate at least one) and can reference `assigned_to` staff id.
- Enforce status enums with `CHECK` constraints:
  - lead status: `new | contacted | qualified | converted | lost`
  - follow-up status: `pending | done | cancelled`
  - task status: `todo | in_progress | done`
  - priority: `low | medium | high`
- Overdue is **computed** (status pending/todo + `due_at < now`), never stored.
- All write endpoints log to `activity_log` (`entity_type`, `entity_id`, `action`, `meta`).

## API Contract

Base: `/api`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard` | KPI counts, today's follow-ups, overdue tasks, recent activity |
| GET/POST | `/leads` | list (with `?search=&status=`) and create |
| POST | `/leads/import` | CSV upload (multipart or text body) -> inserted + skipped rows |
| GET/PATCH/DELETE | `/leads/:id` | view, update (incl. status), delete |
| POST | `/leads/:id/convert` | convert lead to patient |
| GET/POST | `/patients` | list (with search) and create |
| GET/PATCH/DELETE | `/patients/:id` | patient detail (with follow-ups/tasks), update, delete |
| GET/POST | `/follow-ups` | list (filters: `status`, `scope=today|overdue|upcoming`, `entity`) and create |
| PATCH/DELETE | `/follow-ups/:id` | mark done/cancelled, reschedule, delete |
| GET/POST | `/tasks` | list (filters: `status`, `priority`, `assigned_to`) and create |
| PATCH/DELETE | `/tasks/:id` | update status/assignee/priority, delete |
| GET | `/staff` | list staff for assignment dropdowns |

Return `{ data }` on success, `{ error }` with proper 4xx/5xx on failure.
Validate inputs server-side (required name + phone for leads/patients, valid
dates, valid ids). Never trust client-only validation.

CSV import for leads: accept headers
`name,phone,email,source,status,notes`. Trim values, skip rows missing
name or phone, dedupe on phone (return `{ imported, skipped, errors[] }`).
Show a preview + import summary toast in the UI.

## UI / UX Requirements

First load the companion **`frontend-design`** skill (`.agent/skills/frontend-design/SKILL.md`)
and apply its process: make deliberate typographic/visual choices, avoid the
generic AI-design tells, spend boldness in one place, and self-critique. The
fixed light-theme direction in this project is the brief's pinned visual
direction and always wins over generic defaults.

Read `references/design-system.md` for exact tokens and components, and
`references/screens.md` for per-page layouts.

Non-negotiables:
- **Light theme only** - airy white/slate surfaces, teal/blue medical accent,
  soft borders, subtle shadows. No dark mode unless asked.
- **Readable & scannable** - generous spacing, max 1 primary action per view,
  clear status pills with semantic colors, readable tables on desktop and
  card lists on mobile.
- **Interactive** - loading skeletons, empty states with a CTA, toast feedback
  after every mutation, optimistic toggle where safe, confirm dialog for deletes.
- **Every list is actionable** - search, filter, create, and inline status
  changes without page reloads.
- **Forms** - inline validation messages, sensible defaults, Enter-to-submit,
  and disabled submit while saving.
- **Accessible** - semantic buttons, labeled inputs, focus rings, `aria-label`
  on icon-only controls, Escape closes modals, min 40px tap targets.
- **Responsive** - sidebar collapses to a top bar/drawer under `md`; tables
  become stacked cards on small screens.

## Implementation Order

When building from scratch, follow this order and verify each step:

1. Scaffold `client/` and `server/`, root `package.json` scripts, proxy config.
2. Create SQLite schema + seed data (`references/data-model.md` seed section).
3. Build API routes and test each with curl/PowerShell `Invoke-RestMethod`.
4. Build app shell (sidebar, topbar, routes) + shared UI primitives.
5. Build Dashboard -> Leads (incl. CSV upload) -> Patients -> Follow-ups -> Tasks.
6. Run typecheck/build, click through all flows against the live API, fix UX gaps.

## Quality Bar

- `npm run typecheck` and `npm run build` pass with zero errors.
- Every CRUD action persists across a server restart (real SQLite, not memory).
- No placeholder "Lorem ipsum" data in the final UI; use seeded realistic data.
- No dead buttons - every control works or is removed.
- Keep the demo fast: dashboard loads under ~300ms locally.
