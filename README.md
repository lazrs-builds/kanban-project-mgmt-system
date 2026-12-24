# Group Project & Deadline Tracker

A responsive, web-based project management application inspired by Kanboard's core workflow. Accessible from desktop and mobile browsers via a single HTTPS URL with no local installation required for end users.

## Core Features
- **Role-Based Access & Group Management:** Supports `Admin`, `Manager`, and `Member` roles with reusable groups (2+ members) assigned to projects and a unified admin overview.
- **Kanban Board & Deadline Tracking:** Drag-and-drop columns (`To Do`, `In Progress`, `Review`, `Done`) with task CRUD, assignees, priorities, due dates, real-time sync, and `Upcoming` / `Due Today` / `Overdue` views.
- **Deadline Announcements:** Automated daily check for approaching (24–48h) and lapsed deadlines surfaced via in-app announcement banners (with optional daily email digests).
- **Document Sharing:** Private file uploads served via signed URLs alongside external document links attached to projects and tasks.

## Tech Stack
- **Frontend & API:** Next.js (App Router), Tailwind CSS
- **Database, Auth, Storage & Realtime:** Supabase (PostgreSQL with Row Level Security)
- **Hosting & Scheduled Jobs:** Vercel (including daily Vercel Cron)

## Getting Started
1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure your Supabase and app keys.
3. Start the development server:
   ```bash
   npm run dev
   ```
