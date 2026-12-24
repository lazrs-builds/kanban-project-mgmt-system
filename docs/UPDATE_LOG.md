# Update Log

Brief technical record of each merged change so contributors can review what changed and what comes next.

---

## Phase 1 — Project Scaffold & Supabase Wiring
- **Summary:** Scaffolded Next.js (App Router, TypeScript, ESLint, `src/` directory) with Tailwind CSS, installed `@supabase/supabase-js` and `@supabase/ssr`, added browser/server Supabase client helpers, added `/api/health`, and replaced the default starter page with a neutral placeholder.
- **Key files added/updated:** `package.json`, `next.config.ts`, `tsconfig.json`, `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/app/api/health/route.ts`, `src/app/page.tsx`, `CHANGELOG.md`, `docs/ROADMAP.md`, `docs/UPDATE_LOG.md`
- **Dependencies / env vars / migrations:**
  - Packages added: `@supabase/supabase-js`, `@supabase/ssr`
  - Env vars needed in `.env.local` and Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (leave `CRON_SECRET` / `RESEND_API_KEY` empty until Phase 8)
  - SQL migrations: None yet
- **Next milestone:** Phase 2 — create PostgreSQL schema and Row Level Security policies in `supabase/migrations/`.

## Baseline — Repository Initialization
- **Summary:** Added repository layout, `.gitignore`, `.env.example`, pull request template, `README.md`, `CHANGELOG.md`, `docs/ROADMAP.md`, and `docs/UPDATE_LOG.md`.
- **Files added:** `.gitignore`, `.env.example`, `.github/pull_request_template.md`, `README.md`, `CHANGELOG.md`, `docs/ROADMAP.md`, `docs/UPDATE_LOG.md`, `supabase/migrations/.gitkeep`
- **Dependencies / env vars / migrations:** None yet.
- **Next milestone:** Phase 1 — scaffold Next.js App Router, Tailwind CSS, Supabase client helpers, and Vercel connection.
