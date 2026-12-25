# Teatalk — Management Performance & Task System

A streamlined, responsive web app built from the **Teatalk Management Performance & Evaluation** specification. Designed to be simple to use, role-scoped, and transparent so every team member can view their own and others' performance scores.

## Configured Roles & Access

| User | Email | Role | Access Scope |
| --- | --- | --- | --- |
| Director | `director@teatalk.com` | Director / Admin | Full dashboard, all reports, approvals, scoring, evaluations, meetings |
| Jibin Mathew | `jibin@teatalk.com` | GM & Central Kitchen Head | GM & Central Kitchen reports, assigned tasks, own score (+ view team scores) |
| Farhan Siddique | `farhan@teatalk.com` | HR & Total Outlet Operations Head | HR & Operations reports, assigned tasks, own score (+ view team scores) |
| Ajmal Rasheed | `ajmal@teatalk.com` | Purchase Manager | Purchase & Inventory reports, assigned tasks, own score (+ view team scores) |

## Key Features

- **Executive Dashboard** — Live Weekly & Monthly KPIs (Total Tasks, Achieved, Pending, Overdue, Completion Rate), transparent team performance leaderboard, current vs previous period chart, and carried-forward action tracker.
- **Tasks & Action Tracker** — Weekly & monthly tasks with priority, expected result/target, due date, proof file upload, and automatic carry-forward flagging. Only the **Director** can approve a task to count as **Achieved**. Includes CSV export.
- **Weekly & Monthly Meetings** — Log date, attendees, agenda, discussion, decisions, next review date, linked action items, and jump straight to assigning tasks or evaluating performance for that meeting.
- **Performance Evaluations (100 Marks)** — Exact PDF scoring model:
  - Task Completion (**40 marks** — auto-calculated from approved tasks)
  - Department KPI Achievement (**30 marks**)
  - Weekly Report Submission (**15 marks**)
  - Follow-up & Responsibility (**15 marks**)
  - Grade scale: `90–100` Excellent, `80–89` Very Good, `70–79` Good, `60–69` Needs Improvement, `<60` Poor
  - Print-friendly **Print / PDF** scorecard report.
- **Department Reports** — Pre-structured checklists for Jibin, Farhan, and Ajmal with proof attachment and Director review notes.
- **Roles, Free DB Setup & Audit History** — Copyable `supabase/schema.sql` and live audit trail.

## Free Database Backend: Supabase (PostgreSQL + Auth + Storage)

This app runs in **two modes** automatically:

1. **Instant Local Mode (Zero Setup)** — Starts immediately using seeded browser `localStorage` data so you can explore every screen and role right away.
   - Demo password for all 4 accounts: `password123` (or click a role card on the sign-in screen).
2. **Live Multi-User Mode (Free Supabase PostgreSQL)** — Recommended for real multi-device team use:
   1. Create a free project at [supabase.com](https://supabase.com) (500 MB PostgreSQL, built-in Auth, 1 GB file storage).
   2. Open **SQL Editor → New Query**, paste [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
   3. In **Authentication → Users → Add User**, create the 4 accounts:
      - `director@teatalk.com`
      - `jibin@teatalk.com`
      - `farhan@teatalk.com`
      - `ajmal@teatalk.com`
      *(A database trigger automatically populates each user's role, title, and department.)*
   4. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
   5. Restart `npm run dev` (or deploy to Vercel / Netlify free tier with those 2 env vars).

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
