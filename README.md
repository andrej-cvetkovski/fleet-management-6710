# Fleet Management

An English-language, mobile-friendly Angular app for a trucking company's office staff: vehicles, trailers, drivers, document expiries, repairs and oil changes, clients, invoices, and live tracking of active loads.

All data in the app is made up.

**Live site:** https://fleet-management-6710.cvetkovski-a13.workers.dev

## Demo login

**Suggested: sign in as the admin.** It is the only account that can see and do everything (loads, vehicles and invoices).

| Name                             | Role        | Email                         | Password     |
| -------------------------------- | ----------- | ----------------------------- | ------------ |
| **Andrej Cvetkovski** (suggested) | Admin       | `andrej.cvetkovski@fleet.mk`  | `andrej2026` |
| Demo Dispatcher                  | Dispatcher  | `dispatcher@fleet.demo`       | `demo1234`   |
| Elena Stojanovska                | Accountant  | `elena.stojanovska@fleet.mk`  | `elena2026`  |
| Viktor Nikolov                   | Dispatcher  | `viktor.nikolov@fleet.mk`     | `viktor2026` |
| Marko Petrovski                  | Maintenance | `marko.petrovski@fleet.mk`    | `marko2026`  |

The other accounts are there to try each role's limits.
All the people are made up. Logins are Supabase Auth accounts; public sign-up is turned off.

| Who can…                                   | Dispatcher | Accountant | Maintenance | Admin |
| ------------------------------------------ | :--------: | :--------: | :---------: | :---: |
| Add, edit, delete loads; road updates      |     ✓      |            |             |   ✓   |
| Add, edit, delete vehicles; log repairs    |            |            |      ✓      |   ✓   |
| See and create invoices                    |            |     ✓      |             |   ✓   |

Everyone else can view loads and vehicles but not change them. The database enforces these rules (row-level security), not only the screens.

The login screen also has a **Fill in** button (it fills in the demo dispatcher) and **Remember me**: ticked, you stay signed in after closing the browser; not ticked, the login ends when the browser is closed.

## Stack

Angular 22 (standalone components, signals, zoneless), Angular Material 3, TypeScript.
Supabase (Postgres + Auth) stores the data, so every browser and phone sees the same records.
Hosted on Cloudflare Workers (static assets), deployed automatically on every push to `main`.
Leaflet with OpenStreetMap tiles for the maps; Supabase Realtime so open pages update when someone records something.

## Database

- `supabase/migrations/0001_schema.sql`: tables, constraints and row-level security. Only signed-in users listed in the `staff` table can read or change data; anonymous visitors get nothing.
- `supabase/migrations/0002_loads.sql`: loads and road updates. A trigger enforces the status rules (planned → in transit → at border → unloaded) and keeps updates in time order; only dispatchers can write.
- `supabase/migrations/0003_admins_edit_loads.sql`: admins can change loads too.
- `supabase/migrations/0004_maintenance_and_invoices.sql`: the maintenance role (only maintenance and admins change vehicles and repairs) and the invoices table (accountant and admins only).
- `supabase/migrations/0005_documents.sql`: trucks' transport license and tachograph, CMR insurance for trucks only, and the company's own transport licenses.
- `supabase/migrations/0006_own_vehicle_documents.sql`: documents are tracked for our own vehicles only.
- `supabase/migrations/0007_delete_loads.sql`: only loads that were never on the road can be deleted (removed again in 0009).
- `supabase/migrations/0008_correct_road_updates.sql`: a road update can be corrected, and the latest one undone.
- `supabase/migrations/0009_delete_any_load.sql`: any load can be deleted.
- `supabase/seed.sql`: all the made-up sample data; `supabase/seed-loads.sql`: only loads and road updates. Both are generated from the same TypeScript seed files the unit tests use, with `npm run seed:sql`. Times are relative to when the SQL runs, so the demo always looks current.
- The app holds only the publishable key, which is meant to be public. The secret key is never in the code.

## Run it locally

Needs Node 24 (see `.node-version`).

```
npm install
npm start          # http://localhost:4200
npm test           # unit tests (Vitest)
npm run build      # production build in dist/
npm run seed:sql   # regenerate supabase/seed.sql and seed-loads.sql
```

The app connects to the project's Supabase database. To use your own, run the migrations in `supabase/migrations/` in order, then `supabase/seed.sql`, in the Supabase SQL Editor, and create the staff logins in Supabase Auth.

## Vehicles, drivers and clients

- **Vehicles** (`/vehicles`): tractors and trailers, own and subcontracted, in one list with filters by type, ownership and document status. The detail page shows the documents, the coupled trailer or tractor, the driver and the repair log.
- **Repairs and oil changes:** repairs are logged per vehicle and can be printed for a date range. Oil is changed every 60,000 km; the **Oil changes** page shows how far each own tractor is from its next change.
- **Drivers** (`/drivers`): phones, tractor, trailer, current load and driving time.
- **Clients** (`/clients`): address, VAT number, IBAN (checked), SWIFT, contacts and the client's loads. Cities are picked from a list, so the same city can't be spelled two ways.

## Loads and driving time

- **Loads board** (`/loads`): loads on the road with a map of their last known positions, status, time since the last update and each driver's driving time.
- **Road updates:** the dispatcher records departures, positions, breaks, border arrival and crossing, and unloading after calling the driver. An active load should be updated every **15 minutes**; after 15 it shows "Update due", after 25 "Overdue", with a counter in the top bar and the browser tab.
- **Correcting mistakes:** the time, place and note of any update can be changed, as long as the updates stay in order. If the wrong thing was recorded, the latest update can be undone, which puts the load back in the status it had before. The driving time and arrival estimate are worked out again.
- **Deleting loads:** any load can be deleted, after a confirmation. The road updates go with it, so for a driven load the confirmation says that its driving will no longer count in the driver's driving time.
- **Driving time (AETR):** from those updates the app estimates when each driver needs a break: 4 h 30 of driving, then 45 minutes (or 15 + 30); 9 h a day (10 h twice a week); 56 h a week; 90 h in two weeks. It is an estimate from the dispatcher's updates, not the tachograph.
- **Arrival estimate:** for loads with our own driver, the load page and the board show when the truck should arrive, breaks and daily rests included, and whether that is later than planned. The road distance left is the straight line × 1.3, driven at 70 km/h; the app then plays the trip forward, adding a 45-minute break after 4 h 30 and an 11-hour rest after the day's driving limit. Border waiting, traffic and time at stops on the way are not included. If a driving truck has had no update for 4 h 30, there is no estimate until someone records one.
- **City search:** routes and positions are picked from every European city with 5,000+ inhabitants (about 20,000), loaded only when needed.

## Compliance

- **Compliance** (`/compliance`): the company's international and domestic transport licenses and every vehicle document in one list, most urgent first, with search and a button per document (registration, CMR insurance, transport license, tachograph, fire extinguisher, company licenses), plus **Expired** and **Upcoming (30 days)**, which combine with them.
- **Documents tracked:** trucks have registration, CMR insurance, a transport license (international or domestic), the tachograph (last inspection and next due, every 2 years) and the fire extinguisher. Trailers have registration and the fire extinguisher. Only our own vehicles are tracked; subcontractors' documents are their responsibility.
- **Renew:** maintenance and admins enter how many days the renewed document is valid (from today) or its new expiry date; for the tachograph, also when the inspection was done. The app saves the date and keeps tracking it.

## Invoices

- **List** (`/invoices`): every invoice, newest first, with a search across invoice and load number, client, plates, cities, cargo and description.
- **Create / edit**: client (type to search), invoice number, date, payment days, and the **planned payment date** worked out from them. Truck and trailer come from the vehicle list; **Temporary truck / trailer** unlocks a field to type the plate of a vehicle that isn't ours.
- **Load:** pick it by load number from the loads list (fills in the route, dates, cargo and weight, plus the client, truck and amount if still empty), or use **manual entry**. The details are copied onto the invoice, so later changes to the load don't alter it.
- **Amount:** net amount in EUR, VAT 0%, 5% or 18%, with VAT and total shown, plus a free-text description.

## AI usage

Using AI is part of this project's brief. I built it together with Claude (Anthropic's AI assistant), using Claude Code in VS Code.

**How we worked:** I described each feature in plain words, often with screenshots of the old system. Claude proposed an approach and wrote the code and tests. I then tried it in the browser and gave feedback until it worked the way the company needs. Claude ran the tests and checked each feature in a browser before handing it over. I checked it on the live site. The [dev log](DEVLOG.md) records each step.

**What I did**

- Defined the product. The app is a rebuild of the PHP system my family's trucking company uses. I chose which screens to keep, which to cut (the truck phone field, PINs, services on subcontractor vehicles) and what to add.
- Brought the trucking knowledge and wrote the business rules:
  - Only dispatchers and admins change loads.
  - Dispatchers are reminded to update a load after 15 minutes and warned after 25.
  - Oil is changed every 60,000 km.
  - A maintenance role that alone (with admins) changes vehicles, repairs and document dates; invoices only for the accountant and admins.
  - Which documents each vehicle has: CMR insurance, the transport license and the tachograph for trucks only, nothing for subcontractors, plus the company's own licenses.
  - What an invoice needs: client, free-format number, payment days and planned payment date, temporary vehicles, a load from the list or entered by hand, and VAT of 0%, 5% or 18%.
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
  - **Arrival estimate** (`features/loads/arrival.ts`, `distance.ts`). It plays the rest of a trip forward from the driver's current AETR state, adding each break and daily rest.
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
  features/auth/        login page
  features/dashboard/   key figures, loads on the road, breaks, documents, unloads by country
  features/loads/       loads board, detail, form, road updates, AETR engine, arrival estimate, map
  features/vehicles/    vehicles, repairs, repair print, oil changes
  features/drivers/     drivers
  features/clients/     clients
  features/compliance/  company and vehicle documents, renew dialog
  features/invoices/    invoice list, detail and form
  layout/shell/         sidebar, top bar and user menu around every signed-in page
  shared/           reusable pieces: DataTable store base, validators, expiry rules, page states
scripts/            generate-seed-sql.ts (writes the seed SQL), build-europe-cities.ts
supabase/           migrations and seed SQL
```
