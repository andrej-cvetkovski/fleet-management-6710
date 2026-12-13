# DEVLOG

## 2026-12-13: Project setup, login and app shell

- Created the Angular 22 project (standalone, zoneless, SCSS, Vitest) and added Angular Material 3 with an azure/orange theme, the Inter font and Material Symbols icons.
- **Login** (`/login`): reactive form with validation messages, show/hide password, a loading state, an error message and a "Fill in" button for the demo account. On wide screens a brand panel sits beside the form; on phones only the form shows.
- **Auth**: `AuthService` keeps the user in a signal and the session in `localStorage`. For now it checks one demo account locally, behind the same API that Supabase Auth will use later. `authGuard` protects every page except `/login` and returns the user to the page they wanted after sign-in. `guestGuard` keeps signed-in users away from the login page.
- **Shell**: a sidebar on desktop that becomes a slide-out menu on phones, a top bar with a user menu and sign-out, and a "Skip to content" link for keyboard users.
- **Dashboard**: key figures, active loads with status and ETA pills, documents needing action (expired or due within 30 days) and unloads by country, all from made-up sample data.
- Loads, Vehicles, Drivers, Compliance and Clients are routed to a "coming soon" page.
- Lazy-loaded the shell so the initial bundle stays under the 500 kB budget (315 kB).
- Added two more made-up staff accounts (an accountant and an admin) besides the demo dispatcher, so sign-in can be tested as different people.
- Tests: `AuthService` (wrong password, sign-in, sign-out) and the app bootstrap.

**Next:** Supabase project and schema, seed script, then Vehicles and Compliance.
