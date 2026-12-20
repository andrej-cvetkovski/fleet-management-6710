# Fleet Management

An English-language, mobile-friendly Angular app for a trucking company's office staff: vehicles, trailers, drivers, document expiries, clients, and live tracking of active loads.

All data in the app is made up.

**Live site:** https://fleet-management-6710.cvetkovski-a13.workers.dev

## Demo login

| Name              | Role       | Email                        | Password     |
| ----------------- | ---------- | ---------------------------- | ------------ |
| Demo Dispatcher   | Dispatcher | `dispatcher@fleet.demo`      | `demo1234`   |
| Elena Stojanovska | Accountant | `elena.stojanovska@fleet.mk` | `elena2026`  |
| Viktor Nikolov    | Admin      | `viktor.nikolov@fleet.mk`    | `viktor2026` |

All three people are made up. Logins are Supabase Auth accounts; public sign-up is turned off. Roles are stored, but they don't change what a user can see yet.

The login screen also has a **Fill in** button.

## Stack

Angular 22 (standalone components, signals, zoneless), Angular Material 3, TypeScript.
Supabase (Postgres + Auth) stores the data, so every browser and phone sees the same records.
Hosted on Cloudflare Workers (static assets), deployed automatically on every push to `main`.
Planned next: Supabase Realtime, Leaflet, Chart.js.

## Database

- `supabase/migrations/0001_schema.sql`: tables, constraints and row-level security. Only signed-in users listed in the `staff` table can read or change data; anonymous visitors get nothing.
- `supabase/seed.sql`: the made-up sample data. It is generated from the same TypeScript seed files the unit tests use, with `npm run seed:sql`.
- The app holds only the publishable key, which is meant to be public. The secret key is never in the code.

## Project layout

```
src/app/
  core/auth/        AuthService (Supabase Auth + staff profile) and route guards
  core/supabase/    the Supabase client, loaded on first use
  core/data/        made-up sample loads (until the loads feature moves to the database)
  layout/shell/     sidebar, top bar and user menu around every signed-in page
  features/auth/    login page
  features/dashboard/
  shared/           reusable pieces: DataTable store base, validators, expiry rules, page states
scripts/            generate-seed-sql.ts (writes supabase/seed.sql)
supabase/           schema and seed SQL
```
