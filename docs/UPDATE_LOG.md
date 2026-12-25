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