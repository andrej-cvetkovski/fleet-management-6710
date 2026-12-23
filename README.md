# Fleet Management

An English-language, mobile-friendly Angular app for a trucking company's office staff: vehicles, trailers, drivers, document expiries, clients, and live tracking of active loads.

All data in the app is made up.

**Live site:** https://fleet-management-6710.cvetkovski-a13.workers.dev

## Demo login

| Name              | Role       | Email                        | Password     |
| ----------------- | ---------- | ---------------------------- | ------------ |
| Demo Dispatcher   | Dispatcher | `dispatcher@fleet.demo`      | `demo1234`   |
| Elena Stojanovska | Accountant | `elena.stojanovska@fleet.mk` | `elena2026`  |
| Viktor Nikolov    | Dispatcher | `viktor.nikolov@fleet.mk`    | `viktor2026` |

All three people are made up. Logins are Supabase Auth accounts; public sign-up is turned off.
**Dispatchers** and **admins** can add loads and record road updates; the accountant sees everything but can't change loads (enforced by the database, not only the screens).

The login screen also has a **Fill in** button.

## Stack

Angular 22 (standalone components, signals, zoneless), Angular Material 3, TypeScript.
Supabase (Postgres + Auth) stores the data, so every browser and phone sees the same records.
Hosted on Cloudflare Workers (static assets), deployed automatically on every push to `main`.
Leaflet with OpenStreetMap tiles for the maps; Supabase Realtime so open pages update when someone records something.

## Database

- `supabase/migrations/0001_schema.sql`: tables, constraints and row-level security. Only signed-in users listed in the `staff` table can read or change data; anonymous visitors get nothing.
- `supabase/migrations/0002_loads.sql`: loads and road updates. A trigger enforces the status rules (planned → in transit → at border → unloaded) and keeps updates in time order; only dispatchers can write.
- `supabase/migrations/0003_admins_edit_loads.sql`: admins can change loads too.
- `supabase/seed.sql`: all the made-up sample data; `supabase/seed-loads.sql`: only loads and road updates. Both are generated from the same TypeScript seed files the unit tests use, with `npm run seed:sql`. Times are relative to when the SQL runs, so the demo always looks current.
- The app holds only the publishable key, which is meant to be public. The secret key is never in the code.

## Loads and driving time

- **Loads board** (`/loads`): loads on the road with a map of their last known positions, status, time since the last update and each driver's driving time.
- **Road updates:** the dispatcher records departures, positions, breaks, border arrival and crossing, and unloading after calling the driver. An active load should be updated every **15 minutes**; after 15 it shows "Update due", after 25 "Overdue", with a counter in the top bar and the browser tab.
- **Driving time (AETR):** from those updates the app estimates when each driver needs a break: 4 h 30 of driving, then 45 minutes (or 15 + 30); 9 h a day (10 h twice a week); 56 h a week; 90 h in two weeks. It is an estimate from the dispatcher's updates, not the tachograph.
- **City search:** routes and positions are picked from every European city with 5,000+ inhabitants (about 20,000), loaded only when needed.

## AI usage

Using AI is part of this project's brief. I built it together with Claude (Anthropic's AI assistant), using Claude Code in VS Code.

**How we worked:** I described each feature in plain words, often with screenshots of the old system. Claude proposed an approach and wrote the code and tests. I then tried it in the browser and gave feedback until it worked the way the company needs. Claude ran the tests and checked each feature in a browser before handing it over. I checked it on the live site. The [dev log](DEVLOG.md) records each step.

**What I did**

- Defined the product. The app is a rebuild of the PHP system my family's trucking company uses. I chose which screens to keep, which to cut (the truck phone field, PINs, services on subcontractor vehicles) and what to add.
- Brought the trucking knowledge and wrote the business rules:
  - Only dispatchers and admins change loads.
  - Dispatchers are reminded to update a load after 15 minutes and warned after 25.
  - Oil is changed every 60,000 km.
  - Break warnings follow the AETR rules.
  - Route suggestions come from a list of European cities, and the map uses Leaflet.
- Gave screenshots of the old system as reference. All the data in this app is made up; no real company data was used.
- Created and set up the accounts and hosting: GitHub, Cloudflare Workers (deploys automatically from `main`) and the Supabase project. I ran the migrations and seed scripts and set the staff roles.
- Tested every feature in the browser and on my phone on the live site, and reported what was wrong or missing. For example, an oil change I saved on my phone did not show on my PC, which is why the data moved to Supabase.
- Reviewed each change, decided the order of the work and made the final call on design and behaviour.

**What Claude did**

- Wrote most of the code, from my requirements and feedback: the Angular components, stores, forms, guards and styling.
- The harder parts:
  - **Database security.** The Supabase schema, row-level security policies, and the triggers that only allow valid load status changes and stop direct edits to a load's status.
  - **AETR engine** (`features/loads/aetr.ts`). It works out driving time, breaks (including the 15 + 30 minute split), daily limits with the two 10-hour days, daily rest, and the weekly and two-week limits from the road updates.
  - **European city search.** The script that turns the GeoNames data into a compact city list, and the search that copes with accents and other spellings (e.g. "stip" finds Štip, "solun" finds Thessaloniki).
  - **Live updates and reminders.** Realtime refresh between users, the update-due reminders (badge, tab title, pop-up) and the Leaflet map.
- Wrote the unit tests and the made-up sample data, and helped write this README and the dev log.

## Credits

- City list: © [GeoNames](https://www.geonames.org/), CC BY 4.0 (`public/data/europe-cities.json`, built with `scripts/build-europe-cities.ts`).
- Map data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

## Project layout

```
src/app/
  core/auth/        AuthService (Supabase Auth + staff profile) and route guards
  core/supabase/    the Supabase client, loaded on first use
  core/data/        country/city lookups and the European city search
  core/clock.ts     the current time as a signal (countdowns, reminders)
  features/loads/   loads board, detail, form, road updates, AETR engine, map
  layout/shell/     sidebar, top bar and user menu around every signed-in page
  features/auth/    login page
  features/dashboard/
  shared/           reusable pieces: DataTable store base, validators, expiry rules, page states
scripts/            generate-seed-sql.ts (writes the seed SQL), build-europe-cities.ts
supabase/           schema and seed SQL
```
