# Changelog

All notable changes to this project are documented here (newest first).

## [Unreleased]
### Added
- **Part 1 (Completed):**
  - PostgreSQL schema and Row Level Security policies (`supabase/migrations/001_initial_schema.sql`) for `profiles`, `groups`, `group_members`, `projects`, `tasks`, `announcements`, and `documents`, plus triggers and Realtime publication.
  - Responsive desktop/mobile UI shell with CSS-variable light/dark theme toggle (`src/components/AppShell.tsx`, `src/components/ThemeToggle.tsx`).
  - Supabase Auth flows (`/login`, `/signup`, `/auth/callback`), Next.js 16 session proxy (`src/proxy.ts`), role display/sign-out in sidebar, and role-checked `/admin` placeholder.
  - Placeholder routes for `/board`, `/deadlines`, `/documents`, and `/admin`.
  - Next.js 16 (App Router, TypeScript, ESLint), Tailwind CSS, Supabase clients, and `/api/health`.

### Added
- **Part 2 (Completed):**
  - **Admin & Groups (`/admin`)**: Overview dashboard with completion progress bars, reusable group CRUD (2+ members), project CRUD with group assignment, and user role management (`admin`, `manager`, `member`).
  - **Kanban Board (`/board`)**: Project selector, drag-and-drop columns (`To Do`, `In Progress`, `Review`, `Done`) powered by `@dnd-kit`, task CRUD modal with group-filtered assignees, and live Supabase Realtime sync.
  - **Deadlines (`/deadlines`)**: Filtered views for **Overdue**, **Due Today**, and **Upcoming** open tasks with WCAG-friendly status/priority badges and quick links to `/board`.

### Added
- **Part 3 (Completed):**
  - **Automated Deadline Alerts & Live Banners**: Added daily Vercel Cron endpoint (`src/app/api/cron/deadlines/route.ts`, `vercel.json`) protected by `CRON_SECRET` to sync `approaching` (within 48h) and `overdue` announcements, plus live Supabase Realtime dismissible banners (`src/components/AnnouncementBanner.tsx`).
  - **Documents Sharing (`/documents`)**: Added private Supabase Storage bucket and RLS policies (`supabase/migrations/002_storage_documents.sql`), private file uploads with time-limited signed URLs, external link sharing, optional task association, project filtering, and RLS-enforced deletion.
