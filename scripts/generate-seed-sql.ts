/**
 * Writes supabase/seed.sql from the app's made-up sample data, so the database and the
 * unit tests start from exactly the same records.
 *
 *   npm run seed:sql
 *
 * Writes two files:
 *   supabase/seed.sql        everything (resets all sample tables)
 *   supabase/seed-loads.sql  only loads and road updates (keeps clients, vehicles, drivers, repairs)
 *
 * Document expiry dates and road-update times are written relative to the moment the SQL runs
 * ("current_date + 25", "now() - interval '40 minutes'"), so the demo always looks current.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_CLIENTS } from '../src/app/features/clients/clients.seed';
import { seedDrivers } from '../src/app/features/drivers/drivers.seed';
import { seedRepairs, seedVehicles } from '../src/app/features/vehicles/vehicles.seed';
import { seedLoads, seedRoadEvents } from '../src/app/features/loads/loads.seed';
import type { Stop } from '../src/app/features/loads/load.model';
import { daysUntil } from '../src/app/shared/expiry';

/** The logins created in the Supabase dashboard (Authentication → Users). Passwords are not stored here. Missing logins are skipped. */
const STAFF = [
  { email: 'dispatcher@fleet.demo', name: 'Demo Dispatcher', role: 'dispatcher' },
  { email: 'elena.stojanovska@fleet.mk', name: 'Elena Stojanovska', role: 'accountant' },
  { email: 'viktor.nikolov@fleet.mk', name: 'Viktor Nikolov', role: 'dispatcher' },
  { email: 'andrej.cvetkovski@fleet.mk', name: 'Andrej Cvetkovski', role: 'admin' },
];

type Value = string | number | boolean | null;

function text(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

function sql(v: Value): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return text(v);
}

function textArray(items: string[]): string {
  return items.length ? `array[${items.map(text).join(', ')}]` : `'{}'::text[]`;
}

function json(v: object): string {
  return `${text(JSON.stringify(v))}::jsonb`;
}

/** A date relative to today, as SQL. */
function relativeDate(iso: string | null): string {
  if (!iso) return 'null';
  const days = daysUntil(iso);
  return days === 0 ? 'current_date' : `current_date ${days < 0 ? '-' : '+'} ${Math.abs(days)}`;
}

function insert(table: string, rows: Record<string, string>[]): string {
  const columns = Object.keys(rows[0]);
  const values = rows.map((r) => `  (${columns.map((c) => r[c]).join(', ')})`).join(',\n');
  return `insert into public.${table} (${columns.join(', ')}) values\n${values};\n`;
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Seed data problem: ${message}`);
}

const clients = SEED_CLIENTS.map((c) => ({
  id: sql(c.id),
  name: sql(c.name),
  street1: sql(c.street1),
  street2: sql(c.street2),
  postal_code: sql(c.postalCode),
  city_id: sql(c.cityId),
  vat_number: sql(c.vatNumber),
  timocom_id: sql(c.timocomId),
  iban: sql(c.iban),
  swift: sql(c.swift),
  contacts: json(c.contacts),
  created_at: sql(c.createdAt),
}));

// Tractors first: trailers point at them.
const vehicleList = seedVehicles().sort((a, b) => (a.type === b.type ? 0 : a.type === 'tractor' ? -1 : 1));
const coupled = vehicleList.map((v) => v.tractorId).filter(Boolean);
check(new Set(coupled).size === coupled.length, 'two trailers are coupled to the same tractor');

const vehicles = vehicleList.map((v) => ({
  id: sql(v.id),
  type: sql(v.type),
  ownership: sql(v.ownership),
  subcontractor: sql(v.subcontractor),
  plate: sql(v.plate),
  vin: sql(v.vin),
  year: sql(v.year),
  make: sql(v.make),
  model: sql(v.model),
  color: sql(v.color),
  odometer_km: sql(v.odometerKm),
  trailer_kind: sql(v.trailerKind),
  tractor_id: sql(v.tractorId),
  registration_expiry: relativeDate(v.registrationExpiry),
  cmr_expiry: relativeDate(v.cmrExpiry),
  extinguisher_expiry: relativeDate(v.extinguisherExpiry),
  created_at: sql(v.createdAt),
}));

const drivers = seedDrivers().map((d) => ({
  id: sql(d.id),
  first_name: sql(d.firstName),
  last_name: sql(d.lastName),
  phones: textArray(d.phones),
  tractor_id: sql(d.tractorId),
  active: sql(d.active),
  created_at: sql(d.createdAt),
}));

const own = new Set(vehicleList.filter((v) => v.ownership === 'own').map((v) => v.id));
const repairList = seedRepairs();
check(repairList.every((r) => own.has(r.vehicleId)), 'a repair is logged on a subcontractor vehicle');

const repairs = repairList.map((r) => ({
  id: sql(r.id),
  vehicle_id: sql(r.vehicleId),
  kind: sql(r.kind),
  date: sql(r.date),
  description: sql(r.description),
  odometer_km: sql(r.odometerKm),
  workshop: sql(r.workshop),
}));

/* ---------------------------------------------------------------- Loads */

const generatedAt = Date.now();

/** A timestamp relative to when the SQL runs. */
function relativeTime(iso: string | null): string {
  if (!iso) return 'null';
  const minutes = Math.round((Date.parse(iso) - generatedAt) / 60_000);
  return minutes === 0 ? 'now()' : `now() ${minutes < 0 ? '-' : '+'} interval '${Math.abs(minutes)} minutes'`;
}

/** The planned times inside the stops JSON are relative too. */
function stopsSql(stops: Stop[]): string {
  const iso = (t: string) => `to_char((${t}) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
  const items = stops.map(
    (s) =>
      `jsonb_build_object('kind', ${text(s.kind)}, 'place', ${json(s.place)}, 'address', ${text(s.address)}, ` +
      `'plannedAt', ${s.plannedAt ? iso(relativeTime(s.plannedAt)) : 'null'})`,
  );
  return `jsonb_build_array(${items.join(', ')})`;
}

const loadList = seedLoads(generatedAt);
const eventList = seedRoadEvents(generatedAt);

// Phase and last update are set by the database trigger as the road updates go in.
const loads = loadList.map((l) => ({
  id: sql(l.id),
  reference: sql(l.reference),
  client_id: sql(l.clientId),
  tractor_id: sql(l.tractorId),
  trailer_id: sql(l.trailerId),
  driver_id: sql(l.driverId),
  cargo: sql(l.cargo),
  weight_kg: sql(l.weightKg),
  price_eur: sql(l.priceEur),
  stops: stopsSql(l.stops),
  notes: sql(l.notes),
  created_at: relativeTime(l.createdAt),
}));

// One statement per update, in time order, so the trigger checks each step like a real dispatcher's entry.
const events = [...eventList]
  .sort((a, b) => a.at.localeCompare(b.at))
  .map((e) =>
    insert('road_events', [
      {
        id: sql(e.id),
        load_id: sql(e.loadId),
        kind: sql(e.kind),
        at: relativeTime(e.at),
        place: e.place ? json(e.place) : 'null',
        note: sql(e.note),
        created_at: relativeTime(e.createdAt),
      },
    ]).trim(),
  )
  .join('\n');

const loadsSection = `${insert('loads', loads)}
${events}
`;

const staff = STAFF.map(
  (s) => `insert into public.staff (id, name, role)
  select id, ${text(s.name)}, ${text(s.role)} from auth.users where lower(email) = ${text(s.email)}
  on conflict (id) do update set name = excluded.name, role = excluded.role;`,
).join('\n');

const header = `-- Fleet Management: sample data (all made up).
-- Generated by scripts/generate-seed-sql.ts — do not edit by hand; run "npm run seed:sql" instead.`;

const output = `${header}
-- Run in the Supabase SQL editor after the migrations (0001, 0002) and after creating the three logins.
-- Re-running it resets all sample tables to this data.

begin;

truncate public.road_events, public.loads, public.repairs, public.drivers, public.vehicles, public.clients;

${insert('clients', clients)}
${insert('vehicles', vehicles)}
${insert('drivers', drivers)}
${insert('repairs', repairs)}
${loadsSection}
-- Staff profiles for the logins that exist (missing logins are skipped).
${staff}

commit;

select
  (select count(*) from public.clients)     as clients,
  (select count(*) from public.vehicles)    as vehicles,
  (select count(*) from public.drivers)     as drivers,
  (select count(*) from public.repairs)     as repairs,
  (select count(*) from public.loads)       as loads,
  (select count(*) from public.road_events) as road_updates,
  (select count(*) from public.staff)       as staff;
`;

const loadsOnly = `${header}
-- Only loads and road updates: clients, vehicles, drivers and repairs are left as they are.
-- Run after 0002_loads.sql. Re-running it resets the loads to this data, with times relative to now.

begin;

truncate public.road_events, public.loads;

${loadsSection}
commit;

select
  (select count(*) from public.loads)       as loads,
  (select count(*) from public.road_events) as road_updates;
`;

const folder = resolve(dirname(fileURLToPath(import.meta.url)), '../supabase');
mkdirSync(folder, { recursive: true });
writeFileSync(resolve(folder, 'seed.sql'), output);
writeFileSync(resolve(folder, 'seed-loads.sql'), loadsOnly);
console.log(
  `Wrote supabase/seed.sql and supabase/seed-loads.sql: ${clients.length} clients, ${vehicles.length} vehicles, ` +
    `${drivers.length} drivers, ${repairs.length} repairs, ${loads.length} loads, ${eventList.length} road updates.`,
);
