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

## 2026-12-17: Hosting and clients

- **Hosting:** the app is live on Cloudflare Workers (static assets) and deploys on every push to `main`. `wrangler.jsonc` turns on the single-page-app fallback so deep links work, and `.node-version` pins Node 24.
- **Clients:** list (`/clients`) with search across name, VAT number, city and contacts, plus a country filter. Detail page (`/clients/:id`) with address, VAT, Timocom ID, IBAN (copy button), SWIFT, contacts and the client's loads. Add and edit (`/clients/new`, `/clients/:id/edit`) on one form.
- **Clean locations:** one lookup list of countries (ISO code + English name) and cities (with coordinates). The city is picked from the list, and the country comes from the city, so the old duplicates ("Тетов" / "Тетово" / "ТЕТ", "Croatia" / "Хрватска") can't come back.
- **Data quality:** IBANs are checked with the mod-97 checksum, SWIFT codes by format. Duplicate client names or VAT numbers are refused.
- **Simplified from the old system:** contacts live on the client instead of on a separate page. Dropped the duplicate country names, the numeric code, ISO3, the domestic bank account (a Macedonian IBAN contains it), the export buttons and the page-size selector.
- **Shared pieces:** a `page-state` component gives every screen the same loading, empty, error and not-found look.
- **Data:** 18 made-up clients in 12 countries, stored in `localStorage` until Supabase is set up, so added and edited clients survive a refresh.
- Tests: IBAN/SWIFT validators and the client store (load, create, normalize, duplicates, update). 20 tests pass.

## 2026-12-17 (later): Vehicles, drivers and repairs

- **Vehicles** (`/vehicles`): one list for tractors and trailers, own and subcontracted, replacing the old "own", "subcontractor" and six expiry pages. Filters: type, ownership, document status (needs action / expired / due / OK), plus search by plate, VIN, make or driver. A summary bar counts vehicles with expired or soon-due documents and filters on click.
- **Vehicle detail** (`/vehicles/:id`): details, the three documents with expiry status, the coupled trailer or tractor, the driver, and the repair log.
- **Add/edit vehicle**: tractor/trailer and own/subcontractor switches. Trailer type and coupling appear only for trailers. Coupling a trailer uncouples the tractor's previous trailer. Plates are normalized ("sk4821ab" becomes "SK 4821 AB"), so duplicates are caught however they are typed.
- **Repairs**: add, edit and delete in a dialog (date, what was done, odometer, next service km, workshop). **Print** opens `/vehicles/:id/repairs/print`, a clean A4 page outside the app shell that opens the browser's print dialog by itself (printer, pages, PDF). An optional date range limits what is printed.
- **Drivers** (`/drivers`): list with phone, tractor, trailer and current load. Detail page with a placeholder for driving time. Add/edit with up to three phones (as in the old system), the tractor, and an Active switch.
- **Dashboard**: "Documents needing action" now comes from the real vehicle data.
- **Expiry rules** (`shared/expiry.ts`): pure functions for expired / due within 30 days / OK / no date, counting calendar days so daylight-saving changes and late-evening use don't shift results.
- **Shared store base** (`shared/local-table.ts`): clients, vehicles, drivers and repairs share one loading/saving base, ready to swap for Supabase.
- **Left out**: the old PIN 1–3 fields (dropped for good). The equipment checklist and deleting vehicles are left for later. *(Since then: deleting vehicles was added on 23 December; the equipment checklist was dropped on 27 December.)*
- Tests: 39 pass (expiry rules, vehicle coupling and duplicates, repairs, drivers, clients, validators).

## 2026-12-17 (evening): Oil changes

- **Rule:** engine oil is changed every 60,000 km; "due soon" in the last 5,000 km. Pure functions in `features/vehicles/oil.ts`, unit-tested.
- **Oil changes page** (`/oil-changes`, in the sidebar): one bar per own tractor showing km driven since its last oil change, a dashed line at the 60,000 km limit, status colour plus an icon and text on every bar (never colour alone), a hover/focus tooltip with the dates and readings, and a table with the same numbers. "Log oil change" opens the repair dialog pre-filled with the type and the current odometer.
- **Repair types:** Oil change, Tyres, Repair, Other. The manual "Next service" field is gone; the next oil change is worked out from the rule. An oil change needs an odometer reading.
- **Odometer:** tractors have a current odometer, which moves up automatically when a repair with a higher reading is logged.
- **Subcontractor vehicles:** no repairs, services or oil changes. The vehicle page shows a note instead of the repair log, the print page refuses, and the store rejects them.
- Tests: 50 pass.
- **Removed the truck phone** from vehicles: trucks don't have their own number. Phone numbers live on drivers only.

## 2026-12-20: Supabase

- **Database:** clients, vehicles, drivers and repairs now live in Supabase (Postgres) instead of each browser's `localStorage`, so a change made on a phone shows up on the PC.
- **Schema** (`supabase/migrations/0001_schema.sql`): the business rules are also enforced by the database. Unique plates, VINs, client names and VAT numbers; one trailer per tractor (unique index); oil changes must have an odometer reading; at most three phones per driver; valid types and kinds.
- **Security:** row-level security on every table. Only signed-in users with a row in `staff` (name and role) can read or write, through one `is_staff()` check. Anonymous access is revoked, and public sign-up is turned off.
- **Login:** real Supabase Auth replaces the mock. A login without a staff profile is turned away. The session survives a refresh. Signing out in another tab signs this one out too.
- **Seed data:** `npm run seed:sql` generates `supabase/seed.sql` from the same TypeScript seed files the tests use, so the two can't drift apart. Document expiry dates are written relative to the day the SQL runs.
- **Store base:** `shared/data-table.ts` replaces `local-table.ts`. It maps camelCase fields to snake_case columns and turns database errors (duplicate, missing link, no permission) into readable messages. Coupling a trailer now frees the tractor *before* saving, because the database checks the one-trailer rule on every write.
- **Tests run offline:** stores use an in-memory backend in tests, and the auth tests use a fake Supabase client. One test uses a backend that enforces the one-trailer rule like the database does.
- **Bundle:** the Supabase library loads as its own chunk, so the startup bundle stays at about 339 kB.
- Old `fm.*` data left in browsers by the previous version is cleaned up on start.
- Tests: 59 pass.

## 2026-12-23: Loads, road updates and driving time

- **Who can do what:** only dispatchers add and edit loads and record road updates; everyone else views. Enforced in the database (`is_dispatcher()` in the row-level security policies), and the screens hide the buttons.
- **New load** (`/loads/new`): load number, client, cargo, weight, price, notes; tractor, trailer and driver from the lists already in the system (picking a tractor fills in its trailer and driver); a route of loading and unloading stops in driving order; and the starting status (planned, or already loaded and on the road). It warns, without blocking, when the driver or truck is already on another open load.
- **City search:** every European city with 5,000+ inhabitants (20,299 cities in 53 countries, from GeoNames), loaded on first use. It ignores accents ("stip" finds Štip) and can narrow by country ("frankfurt, de").
- **Road updates:** loaded and departed, position, break started, driving again, arrived at the border, crossed the border, unloaded (or cancelled while planned). Only the steps that make sense are offered, in the app and in a database trigger, which also refuses times out of order or in the future. Editing a load can never change its status.
- **Reminders:** an active load needs an update every 15 minutes. After 15 it shows "Update due", after 25 "Overdue": in the list, on the load, as a counter in the top bar and the browser tab, and as a message when a load becomes due. Dispatchers only.
- **Driving time (AETR):** a pure, unit-tested engine works out each driver's driving from the updates: time to the next break (4 h 30, then 45 min or 15 + 30), daily driving (9 h, 10 h twice a week, reset by a 9-hour rest), weekly (56 h) and two-week (90 h) totals. Shown on the load, the driver, the loads board, the driver list, and as "Breaks coming up" on the dashboard.
- **Map:** Leaflet with OpenStreetMap. The board shows trucks at their last known position, coloured by reminder state (also shown as text). The load page shows the stops and the path from the updates.
- **Live:** loads and road updates use Supabase Realtime, so viewers see a dispatcher's update without reloading.
- **Dashboard, clients, drivers** now use the real loads; the old sample-loads file is gone. "Unloads by country" counts unloaded loads of the last 12 months.
- **Sample data:** 21 loads with 134 road updates, all relative to the time the seed runs: one driver 30 minutes from a break, one on a break, one waiting at the border with an overdue update, one close to the daily limit, planned and finished loads, a subcontracted load and a cancelled one.
- Not done yet: the rest-aware ETA, deleting loads, and correcting a wrong road update (for now, add the right one after it). *(All done since: the ETA on 24 December, the other two on 27 December.)*
- Tests: 103 pass (AETR rules, status rules, reminders, city search, loads store and seed data).
- **Later the same day:** admins can now change loads as well as dispatchers (`can_edit_loads()` replaces `is_dispatcher()`, in `0003_admins_edit_loads.sql`); only the accountant is view-only. Viktor Nikolov's role changed from admin to dispatcher, and Andrej Cvetkovski was added as the admin.

## 2026-12-23 (evening): Maintenance role and invoices

- **Maintenance role:** a fourth staff role. Only maintenance and admins can add, edit and delete vehicles, change document expiry dates and log repairs and oil changes; dispatchers and the accountant see the vehicle pages read-only. Enforced in the database (`can_edit_vehicles()` in the row-level security policies on `vehicles` and `repairs`), by route guards on the vehicle forms, and the buttons are hidden. Marko Petrovski (made up) is the maintenance login.
- **Deleting vehicles:** maintenance and admins can now delete a vehicle. The confirmation says which open load it is on and how many repairs go with it; the database deletes its repairs and clears it from drivers and loads.
- **Invoices** (`/invoices`, accountant and admins only, `can_use_invoices()`): a searchable list and a create / edit form with client search, invoice number, date, payment days and the planned payment date worked out from them. Truck and trailer come from the vehicle list, with a **Temporary** switch for a hired vehicle's plate. The load is picked by number (copying its route, real departure and unloading dates, cargo and weight) or entered by hand. Amount in EUR with VAT of 0%, 5% or 18%, net / VAT / total, and a description. It warns, without blocking, when the load is already invoiced or not unloaded yet.
- **Invoice data is a snapshot:** plates and load details are stored on the invoice, so editing or deleting a load or vehicle later doesn't change an issued invoice. The database checks the payment date (date + days), a unique invoice number and the three VAT rates.
- The account menu now shows your role.
- **Sample data:** 9 invoices (8 for finished loads, 1 entered by hand with a hired truck). Both seed files now include invoices.
- **More sample invoices:** 4 more (13 in all) with mixed number formats (`INV 150/26`, `2026/151`, `F-152`, `TR-2026-153`); the invoice number has no format, only required and unique.
- **README:** the admin (Andrej Cvetkovski) is listed first as the suggested login, as the only account that can see everything.
- **Compliance** (`/compliance`, replaces the "coming soon" page): every vehicle document (registration, CMR insurance, fire extinguisher) in one list, most urgent first, with search and filters (needs action, expired, due, no date; replaced later the same evening, see below). Maintenance and admins **renew** a document in a dialog: either how many days it is valid from today (with 30 days / 6 months / 1 year / 2 years buttons) or the new expiry date; the new date is shown before saving and then tracked like any other.
- **More documents** (`0005_documents.sql`): trucks now have a **transport license** (international or domestic, with expiry) and the **tachograph** (last inspection and next due; the form suggests 2 years later). **CMR insurance is for trucks only**: trailers' CMR dates are cleared and the database refuses them. The **company's own** international and domestic transport licenses are tracked too (new `company_documents` table), on the Compliance page and the dashboard. Renewing the tachograph asks when the inspection was done and counts from that date.
- **Own vehicles only:** documents are tracked only for our own vehicles, like repairs (`0006_own_vehicle_documents.sql` clears and refuses subcontractor vehicles' dates). Subcontractor vehicles are left out of Compliance and the dashboard, show "Not tracked" in the vehicle list, and the form hides their document dates.
- **Compliance filters:** the status buttons (expired, due, no date) are replaced by one button per document (registration, CMR insurance, transport license, tachograph, fire extinguisher, company licenses), each with its count; the list stays most urgent first. A second row, **Expired** and **Upcoming (30 days)**, combines with them (e.g. tachographs that are expired), and each row's counts follow the other.
- Tests: 126 pass (own-vehicle documents); before that, 125 (also truck vs trailer documents and tachograph renewal); before that, 122 (payment dates across month ends and daylight-saving changes, VAT rounding, copying a load, the invoice store rules, vehicle delete, renewing a document, and each role's permissions).

## 2026-12-23 (night): Wrap-up

- **Remember me** on the login page: ticked, the session is kept in `localStorage` and survives closing the browser; not ticked, it is kept in `sessionStorage` and ends with the browser. A small storage adapter for the Supabase client (`core/supabase/session-storage.ts`) does this, and the box starts the way it was left.
- **Dashboard:** removed the "New load" button from the header; new loads are added from the Loads page.
- Removed the unused "coming soon" page (every section in the sidebar is built now).
- **Macedonian translation:** tried, then taken out on purpose. A language switch may come in a later version.
- **README:** added how to run the project locally, a short section on vehicles, drivers and clients, the full project layout, and the migrations in order.
- **Not done:** the rest-aware ETA, deleting loads, and correcting a wrong road update (add the right one after it instead). *(All done since: the ETA on 24 December, the other two on 27 December.)*
- **Database setup done:** migrations `0001` to `0006` are run in Supabase, and every login in the README (including `marko.petrovski@fleet.mk`) exists in Supabase Auth.
- Tests: 130 pass (also where Remember me keeps the session). The build passes with no warnings.

## 2026-12-24: Arrival estimate with rests

- **Why:** the professor's feedback named it as the main missing piece.
- **Distance** (`features/loads/distance.ts`): straight line from the last known position through the stops still ahead, × 1.3 for the road. Updates don't say which stops are done, so the truck is placed on the leg where its position adds the least detour.
- **Estimate** (`features/loads/arrival.ts`): distance at 70 km/h, less what was driven since the last position. It then plays the trip forward from the driver's AETR state: 45 minutes after 4 h 30 of driving, 11 hours after the daily limit. A break in progress is finished first; a recorded stop of 3 hours or more counts as the daily rest. It warns when the weekly or two-week limit could come first.
- **Shown** on the load page (with the number of breaks and rests) and on the loads board, with a mark when it is later than planned.
- **Found while checking in the browser:** a truck "driving" with no update for 20 hours showed "Should have arrived". After 4 h 30 without an update there is now no estimate, and the page asks for a new update.
- **Not included:** border waiting, traffic, time at stops on the way, the reduced 9-hour rest, and loads with a subcontractor's driver.
- **Smaller commits:** this feature is split into one commit per step.
- Tests: 150 pass.

## 2026-12-27: Live GPS tracking dropped

- **Decision:** the live GPS tracking from the proposal is cancelled. Road updates recorded by the dispatcher replace it, and they are way more effective for this app.
- **They say what the truck is doing, not only where it is:** a GPS point can't tell a break from a border queue or an unloading. The driving time, the next break and the arrival estimate are all worked out from those events.
- **They work for every truck:** no device to buy and install and no app for the driver, so subcontractors' trucks are followed the same way as ours.
- **They stay current:** a reminder after 15 minutes without an update, "Overdue" after 25, and Supabase Realtime shows each new update to everyone straight away.
- **The trade-off:** the map shows the last recorded position, not a moving truck, and it depends on the dispatcher calling the driver.

## 2026-12-27 (later): Deleting loads and correcting road updates

- **Why:** the two gaps left in the professor's notes.
- **Delete a load:** a button on the load page, for planned and cancelled loads only. The updates of a driven load are also its driver's driving time, so deleting it would make the driver look more rested than they are. Invoices keep their copied details.
- **Correct an update:** the time, place and note of any update can be changed from the load page. The time has to stay between the updates before and after it.
- **Undo the latest update:** for when the wrong thing was recorded. The load goes back to the status it had before. A load that departed by mistake can be undone back to planned, and then deleted.
- **Driving time and arrival** need no extra code: they are always worked out from the updates, so they follow a correction by themselves.
- **Database** (`0007_delete_loads.sql`, `0008_correct_road_updates.sql`): the same rules as triggers, for dispatchers and admins only. Both must be run in Supabase.
- Tests: 155 pass. All the migrations were also run on a local Postgres, and the new buttons were tried in a browser with sample data.

## 2026-12-27 (evening): Any load can be deleted

- **Changed:** Delete is now on every load, at any time, instead of only planned and cancelled ones. Hiding the button was confusing: it looked as if loads still couldn't be deleted.
- **Always asks first:** a pop-up asks if you are sure. For a driven load it also says that the road updates go with it and that the driving will no longer count in the driver's driving time.
- **Database** (`0009_delete_any_load.sql`): removes the rule from `0007`. Only dispatchers and admins can delete, as before.
- Tests: 155 pass.
