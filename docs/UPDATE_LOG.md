# Update Log

Brief technical record of each merged change so contributors can review what changed and what comes next.

---

## Part 1 — Database Schema, UI Shell & Auth
- **Summary:** Completed all Part 1 foundations: PostgreSQL schema + RLS migration applied in Supabase, responsive desktop/mobile UI shell with theme toggle, Supabase Auth sign-up/login/sign-out flows with Next.js 16 `proxy.ts` session guard, and clean placeholder pages for Part 2 & Part 3 routes.
- **Key files added/updated:** `supabase/migrations/001_initial_schema.sql`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/AppShell.tsx`, `src/components/ThemeToggle.tsx`, `src/lib/supabase/proxy.ts`, `src/proxy.ts`, `src/app/auth/callback/route.ts`, `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/app/board/page.tsx`, `src/app/deadlines/page.tsx`, `src/app/documents/page.tsx`, `src/app/admin/page.tsx`, `CHANGELOG.md`, `docs/ROADMAP.md`, `docs/UPDATE_LOG.md`
- **Dependencies / env vars / migrations:**
  - Packages added: None (uses existing `@supabase/supabase-js` & `@supabase/ssr`).
  - Env vars: Existing 3 Supabase vars (`CRON_SECRET` and `RESEND_API_KEY` remain blank until Part 3).
  - SQL migration applied: `supabase/migrations/001_initial_schema.sql` (7 tables with RLS enabled; `tasks` & `announcements` added to Realtime).
- **Important notes:** Theme colors live as CSS variables in `src/app/globals.css` and can be swapped in one place later. First admin account must be promoted once in Supabase SQL Editor (`update public.profiles set role = 'admin' where email = '...';`).
- **Next milestone:** **Part 2** — Admin group management & dashboard, drag-and-drop Kanban board & task CRUD with realtime sync, and `Upcoming` / `Due Today` / `Overdue` deadline views.

## Phase 1 (Initial) — Project Scaffold & Supabase Wiring
- **Summary:** Scaffolded Next.js 16 (App Router, TypeScript, ESLint, `src/`), Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, Supabase client helpers, `/api/health`, and Vercel connection.
- **Next milestone:** Completed in Part 1 above.

## Part 2 — Groups, Kanban Board & Deadlines
- **Summary:** Completed all Part 2 features: admin-gated group/project/role management and overview dashboard, project-scoped drag-and-drop Kanban board with full task CRUD and live Supabase Realtime sync, and `Overdue` / `Due Today` / `Upcoming` deadline tracking views.
- **Key files added/updated:** `src/app/admin/page.tsx`, `src/app/board/page.tsx`, `src/app/deadlines/page.tsx`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/ROADMAP.md`, `docs/UPDATE_LOG.md`
- **Dependencies / env vars / migrations:**
  - Packages added: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
  - Env vars: No changes (`CRON_SECRET` and `RESEND_API_KEY` remain blank until Part 3).
  - SQL migration applied: None (uses existing `001_initial_schema.sql` tables, RLS policies, and `public.tasks` Realtime publication).
- **Important notes:** All date comparisons (`Date.now()` / `new Date()`) are deferred into `useEffect` to stay compatible with Next.js 16 prerendering. Groups require 2+ members, and Kanban task assignees automatically filter to members of the selected project's assigned group.
- **Next milestone:** **Part 3** — Announcements, Documents & Launch (daily Vercel Cron deadline alerts, private Supabase Storage document sharing, and final QA/launch).

## Part 3 — Announcements, Documents & Launch
- **Summary:** Completed all Part 3 features: daily Vercel Cron deadline checker with live Realtime dismissible announcement banners, private Supabase Storage bucket with signed URL downloads and external link sharing on `/documents`, and final build/QA verification.
- **Key files added/updated:** `supabase/migrations/002_storage_documents.sql`, `vercel.json`, `src/app/api/cron/deadlines/route.ts`, `src/lib/supabase/proxy.ts`, `src/components/AnnouncementBanner.tsx`, `src/components/AppShell.tsx`, `src/app/documents/page.tsx`, `CHANGELOG.md`, `docs/ROADMAP.md`, `docs/UPDATE_LOG.md`
- **Dependencies / env vars / migrations:**
  - Packages added: None (uses existing `@supabase/supabase-js` & `@supabase/ssr`).
  - Env vars: Added `CRON_SECRET` to protect `/api/cron/deadlines` (must also be set in Vercel Environment Variables).
  - SQL migration applied: `supabase/migrations/002_storage_documents.sql` (creates private `project-documents` bucket and project-scoped Storage RLS policies).
- **Important notes:** `/api/cron/deadlines` is allowlisted in `PUBLIC_PATHS` in `src/lib/supabase/proxy.ts` so Vercel Cron is not redirected to `/login`, while requiring `Authorization: Bearer <CRON_SECRET>`. Announcement banner dismissals persist client-side via `localStorage`.
- **Next milestone:** Merge Part 3 PR into `main` and trigger final production Vercel deployment.
