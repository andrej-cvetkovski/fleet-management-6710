-- Fleet Management: database schema.
-- Run once in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run).
-- Safe to re-run: it drops and recreates the app's tables (this deletes their data).

drop table if exists public.repairs cascade;
drop table if exists public.drivers cascade;
drop table if exists public.vehicles cascade;
drop table if exists public.clients cascade;
drop table if exists public.staff cascade;
drop function if exists public.is_staff();

/* ------------------------------------------------------------------ Staff */

-- Who may use the app. A login (auth.users) without a staff row sees nothing.
create table public.staff (
  id    uuid primary key references auth.users (id) on delete cascade,
  name  text not null,
  role  text not null check (role in ('dispatcher', 'accountant', 'admin'))
);

-- Used by every policy below. "security definer" lets it read staff even though staff has RLS on.
create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where id = (select auth.uid()));
$$;

/* ------------------------------------------------------------------ Clients */

create table public.clients (
  id           text primary key default gen_random_uuid()::text,
  name         text not null check (btrim(name) <> ''),
  street1      text not null default '',
  street2      text not null default '',
  postal_code  text not null default '',
  city_id      text not null,
  vat_number   text not null default '',
  timocom_id   text not null default '',
  iban         text not null default '',
  swift        text not null default '',
  contacts     jsonb not null default '[]'::jsonb check (jsonb_typeof(contacts) = 'array'),
  created_at   timestamptz not null default now()
);

create unique index clients_name_key on public.clients (lower(name));
create unique index clients_vat_key on public.clients (vat_number) where vat_number <> '';

/* ------------------------------------------------------------------ Vehicles */

create table public.vehicles (
  id                   text primary key default gen_random_uuid()::text,
  type                 text not null check (type in ('tractor', 'trailer')),
  ownership            text not null check (ownership in ('own', 'subcontractor')),
  subcontractor        text not null default '',
  plate                text not null unique check (btrim(plate) <> ''),
  vin                  text not null default '',
  year                 int check (year between 1980 and 2100),
  make                 text not null default '',
  model                text not null default '',
  color                text not null default '',
  odometer_km          int check (odometer_km >= 0),
  trailer_kind         text check (trailer_kind in ('standard', 'mega', 'reefer', 'box')),
  tractor_id           text references public.vehicles (id) on delete set null,
  registration_expiry  date,
  cmr_expiry           date,
  extinguisher_expiry  date,
  created_at           timestamptz not null default now(),

  -- Trailers have a kind and may be coupled; tractors have neither.
  constraint vehicles_trailer_fields check (
    (type = 'trailer' and trailer_kind is not null)
    or (type = 'tractor' and trailer_kind is null and tractor_id is null)
  ),
  constraint vehicles_not_self_coupled check (tractor_id <> id)
);

create unique index vehicles_vin_key on public.vehicles (vin) where vin <> '';
-- A tractor pulls at most one trailer.
create unique index vehicles_one_trailer_per_tractor on public.vehicles (tractor_id) where tractor_id is not null;

/* ------------------------------------------------------------------ Drivers */

create table public.drivers (
  id          text primary key default gen_random_uuid()::text,
  first_name  text not null check (btrim(first_name) <> ''),
  last_name   text not null default '',
  phones      text[] not null default '{}' check (cardinality(phones) <= 3),
  tractor_id  text references public.vehicles (id) on delete set null,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create unique index drivers_name_key on public.drivers (lower(btrim(first_name || ' ' || last_name)));
create index drivers_tractor_idx on public.drivers (tractor_id);

/* ------------------------------------------------------------------ Repairs */

create table public.repairs (
  id           text primary key default gen_random_uuid()::text,
  vehicle_id   text not null references public.vehicles (id) on delete cascade,
  kind         text not null check (kind in ('oil', 'tyres', 'repair', 'other')),
  date         date not null,
  description  text not null check (btrim(description) <> ''),
  odometer_km  int check (odometer_km >= 0),
  workshop     text not null default '',

  -- The next oil change is worked out from the odometer, so an oil change must have one.
  constraint repairs_oil_needs_odometer check (kind <> 'oil' or odometer_km is not null)
);

create index repairs_vehicle_idx on public.repairs (vehicle_id, date desc);

/* ------------------------------------------------------------------ Access */

-- Only signed-in staff can read or change anything. Anonymous visitors get nothing.
alter table public.staff    enable row level security;
alter table public.clients  enable row level security;
alter table public.vehicles enable row level security;
alter table public.drivers  enable row level security;
alter table public.repairs  enable row level security;

create policy "staff read own row or all if staff" on public.staff
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));

create policy "staff manage clients"  on public.clients  for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "staff manage vehicles" on public.vehicles for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "staff manage drivers"  on public.drivers  for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "staff manage repairs"  on public.repairs  for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

revoke all on public.staff, public.clients, public.vehicles, public.drivers, public.repairs from anon;
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

grant select on public.staff to authenticated;
grant select, insert, update, delete on public.clients, public.vehicles, public.drivers, public.repairs to authenticated;
