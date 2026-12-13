# Fleet Management

An English-language, mobile-friendly Angular app for a trucking company's office staff: vehicles, trailers, drivers, document expiries, clients, and live tracking of active loads.

All data in the app is made up.

## Demo login

| Name              | Role       | Email                          | Password     |
| ----------------- | ---------- | ------------------------------ | ------------ |
| Demo Dispatcher   | Dispatcher | `dispatcher@fleet.demo`        | `demo1234`   |
| Elena Stojanovska | Accountant | `elena.stojanovska@fleet.demo` | `elena2026`  |
| Viktor Nikolov    | Admin      | `viktor.nikolov@fleet.demo`    | `viktor2026` |

All three people are made up. Roles are stored, but they don't change what a user can see yet.

The login screen also has a **Fill in** button.

## Run locally

```bash
npm install
npm start          # http://localhost:4200
npm test           # unit tests (Vitest)
npm run build      # production build in dist/
```

## Stack

Angular 22 (standalone components, signals, zoneless), Angular Material 3, TypeScript.
Planned next: Supabase (Postgres, Auth, Realtime), Leaflet, Chart.js, Cloudflare Pages.

## Project layout

```
src/app/
  core/auth/        AuthService (mock for now, Supabase later) and route guards
  core/data/        made-up sample data used until the database is seeded
  layout/shell/     sidebar, top bar and user menu around every signed-in page
  features/auth/    login page
  features/dashboard/
  shared/           reusable pieces (e.g. the "coming soon" placeholder page)
```
