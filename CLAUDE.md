# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start development server (localhost:3000)
npm run build    # Production build
npm run lint     # ESLint check
```

There is no test suite.

> **Branch policy**: All changes must go through a pull request — do not commit directly to `main`.

## Environment Variables

Required in `.env.local`:

| Variable                                | Purpose                                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --- |
| `AUTH_SECRET`                           | NextAuth secret                                                                                      |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth credentials                                                                             |
| `NEXT_PUBLIC_SUPABASE_URL`              | Supabase project URL                                                                                 |
| `SUPABASE_SERVICE_ROLE_KEY`             | Admin key (server-only, never exposed to client)                                                     |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`         | Public anon key                                                                                      |
| `APP_REGION`                            | Region name used to filter stores (e.g. `"Bruxelles"`)                                               |
| `ANTHROPIC_API_KEY`                     | Claude API key (server-only) for the assistant box and planning with AI |
| `AI_DAILY_LIMIT`                        | Optional. AI requests the manager gets per day with Claude, default 30 |
| `GEMINI_API_KEY`                        | Google Gemini API key: the backup when Claude doesn't answer, or the only AI when there is no Claude key |
| <!--                                    | `PLANNER_BETA_EMAILS`                                                                                | Comma-separated email allowlist for beta access | --> |
| `DEVELOPER_EMAILS`                      | Comma-separated email allowlist for `/admin/support` ticket triage, and the recipients of new-ticket emails. Fails closed: unset means nobody |
| `RESEND_API_KEY`                        | Resend API key for new-ticket email notifications (server-only). Unset disables sending |
| `SUPPORT_FROM_EMAIL`                    | From-address for those emails, on a Resend-verified domain |
| `APP_URL`                               | Optional. Absolute base URL used for links inside emails. Falls back to `VERCEL_PROJECT_PRODUCTION_URL`, then `http://localhost:3000` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Key pair for phone and browser notifications (`npx web-push generate-vapid-keys`; the private one is server-only). Unset turns notifications off. Changing them means everyone has to turn notifications on again |

## Architecture

This is a Next.js 16 App Router application for staff scheduling at Neuhaus chocolate shops. It collects weekly availability from student employees and allows admins to build shift schedules.

### Route Groups & Auth Flow

Two protected route groups each with their own layout:

- **`(admin)/`** — `app/(admin)/layout.tsx` checks session, calls `getAllowData()`, and redirects non-admins to an access-restricted page. Only users with `role === "admin"` and `allowed === true` in Supabase enter.
- **`(user)/`** — `app/(user)/layout.tsx` checks session and `allowed` flag; students and fix employees land here.

The resolved `User` object is passed down to all client components via `UserProvider` → `UserContext`. Consume it with `useUser()` from `context/user-context.tsx`.

### User Roles

Three roles defined in `types.ts`:

- **`student`** — submits weekly availability; reads own planning
- **`fix`** — permanent employees; automatically scheduled every day at their assigned store
- **`admin`** — manages weeks, users, and the shift planner

New sign-ins via Google are inserted into Supabase with `allowed: false` and `role_name: "student"`. An admin must manually approve them in `/admin/all-users`.

### Key Pages

| Route                      | Purpose                                                               |
| -------------------------- | --------------------------------------------------------------------- |
| `/login`                   | Google OAuth sign-in                                                  |
| `/(user)/dashboard`        | Students submit/edit their weekly availability                        |
| `/(user)/planning`         | Students view their published schedule                                |
| `/(user)/settings`         | Notifications, install steps, calendar link, appearance, log out      |
| `/(admin)/admin`           | Upcoming weeks (next week first): replies, open/close for students, link to plan |
| `/(admin)/admin/maker`     | Weekly shift planner (click a day to edit) + assistant box (AI); opens on next week, or `?week={id}` |
| `/(admin)/admin/all-users` | Approve users, change roles, assign stores and timetables              |
| `/(admin)/admin/data`      | Student availability per week (opens on next week); edit a day, download CSV, print |
| `/planning/[weekLabel]`    | Public per-week planning view (navigable by week label)               |
| `/api/export`              | Excel export endpoint                                                 |

### Data Layer

All database access goes through `action/supabase.ts` using `supabaseAdmin` (`utils/supabase/admin.ts`), which is a Supabase client created with the **service role key** — it bypasses Row Level Security entirely. Never use this client on the client side.

Key Supabase tables: `User`, `Week`, `Availability`, `shifts`, `store`, `notifications`, `shift_slot` (hours per time slot; defaults in `lib/shift-slots.ts`), `push_subscription` (devices with notifications on), `notification_setting` (kinds someone turned off), `excel_name` and `excel_import` (what "Copy from Excel" remembers).

**Draft and publish**: students (planning page, calendar feed) only see a week's shifts once `Week.published_at` is set. Always write shifts through `saveWeekSchedule`, which also notifies the people whose shifts changed. Notifications go through `notifyPeople` in `lib/push.ts`.

**Copy from Excel**: the planner reads the manager's own Excel (file or Google Sheets link). `lib/excel-import.ts` reads it and turns it into shifts, `components/excel-import-dialog.tsx` asks what is unclear, `action/excel-import.ts` adds people and weeks. People added by name only have an `@employee.local` address and can't sign in (`hasAccount`); giving a new account access can link it to such a person. Names and colours of absences live in `lib/absences.ts`.

**Loading a page**: `page.tsx` (server) checks the role and passes one un-awaited loader from `action/page-data.ts` to its client component, which reads it with `initialOrFresh` (`lib/initial-data.ts`). Don't call several server actions from an effect: the browser runs them one after another. `vercel.json` keeps the functions in Frankfurt, near the database in Zurich.

**Week ID format**: `"{year}-{weekNumber}"` (e.g., `"2025-42"`). This string is used as the primary key in the `Week` table and as a foreign key in `Availability`.

### AI Schedule Generation

`action/generate-planning.ts` calls the AI with a structured prompt containing stores, fix employees, student availabilities, and an optional manager note. People are numbered in it: email addresses never go to the AI. It returns a JSON array of shifts which are validated against known store IDs before being saved. When the week already holds shifts they are kept: it only adds what is missing, within everyone's hours. The AI decides who works when; `lib/store-staffing.ts` then evens out the days and chooses the students' stores, from the usual staff per store and weekday (counted in the manager's Excel plannings), unless the manager's sentence already decides it.

**Assistant box** (`components/planner-assistant.tsx`, on the planner): the manager writes what should change. `action/planner-assistant.ts` lets the AI turn that sentence into requests (it gets names and stores, never emails or availability); `lib/planner-assistant.ts` decides by fixed rules who can take a shift. Students are suggested first; employees are only offered. Nothing changes until Apply, and then it is an unsaved edit like any other.

**Which AI**: `lib/ai.ts` asks Claude Haiku first and Google Gemini 2.5 Flash as backup. Every request goes through `askAi` after `aiLimitProblem`, and is logged with `logAiGeneration`, which is what the daily limit counts.

### UI Components

shadcn/ui (`components/ui/`) built on Radix UI primitives with Tailwind CSS v4. Toast notifications use `sonner`. The weekly planner edits shifts through a per-day dialog (`react-dnd` is installed but unused). Date utilities use `date-fns`.

`help_functions.ts` contains shared pure functions: `getWeekStartDate` (ISO week calculation), `getAvailabilityForDate`, `AVAILABILITY_STYLES`, and others used across both admin and user views.
