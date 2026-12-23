-- Fleet Management: the maintenance role, and invoices.
-- Run once in the Supabase SQL editor, after 0003_admins_edit_loads.sql.
-- Safe to re-run: it recreates the invoices table (this deletes its data) and changes no other data.
--
--   Vehicles and repairs: everyone on the staff can see them; only maintenance and admins can change them.
--   Invoices: only the accountant and admins can see or change them.

/* ------------------------------------------------------------------ Maintenance role */

alter table public.staff drop constraint if exists staff_role_check;
alter table public.staff add constraint staff_role_check
  check (role in ('dispatcher', 'accountant', 'admin', 'maintenance'));

create or replace function public.can_edit_vehicles()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where id = (select auth.uid()) and role in ('maintenance', 'admin'));
$$;

revoke execute on function public.can_edit_vehicles() from public, anon;
grant execute on function public.can_edit_vehicles() to authenticated;

drop policy if exists "staff manage vehicles" on public.vehicles;
drop policy if exists "staff manage repairs" on public.repairs;
drop policy if exists "staff read vehicles" on public.vehicles;
drop policy if exists "editors add vehicles" on public.vehicles;
drop policy if exists "editors edit vehicles" on public.vehicles;
drop policy if exists "editors delete vehicles" on public.vehicles;
drop policy if exists "staff read repairs" on public.repairs;
drop policy if exists "editors add repairs" on public.repairs;
drop policy if exists "editors edit repairs" on public.repairs;
drop policy if exists "editors delete repairs" on public.repairs;

create policy "staff read vehicles" on public.vehicles for select to authenticated using ((select public.is_staff()));
create policy "editors add vehicles" on public.vehicles for insert to authenticated with check ((select public.can_edit_vehicles()));
create policy "editors edit vehicles" on public.vehicles for update to authenticated
  using ((select public.can_edit_vehicles())) with check ((select public.can_edit_vehicles()));
create policy "editors delete vehicles" on public.vehicles for delete to authenticated using ((select public.can_edit_vehicles()));

create policy "staff read repairs" on public.repairs for select to authenticated using ((select public.is_staff()));
create policy "editors add repairs" on public.repairs for insert to authenticated with check ((select public.can_edit_vehicles()));
create policy "editors edit repairs" on public.repairs for update to authenticated
  using ((select public.can_edit_vehicles())) with check ((select public.can_edit_vehicles()));
create policy "editors delete repairs" on public.repairs for delete to authenticated using ((select public.can_edit_vehicles()));

/* ------------------------------------------------------------------ Invoices */

drop table if exists public.invoices cascade;

create or replace function public.can_use_invoices()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where id = (select auth.uid()) and role in ('accountant', 'admin'));
$$;

revoke execute on function public.can_use_invoices() from public, anon;
grant execute on function public.can_use_invoices() to authenticated;

create table public.invoices (
  id               text primary key default gen_random_uuid()::text,
  number           text not null check (btrim(number) <> ''),
  client_id        text not null references public.clients (id) on delete restrict,
  issue_date       date not null,
  payment_days     int not null check (payment_days between 0 and 365),
  -- The planned payment date: always the invoice date plus the payment days.
  due_date         date not null,

  -- A vehicle from our list (id set), or a temporary one typed by hand (id null).
  -- The plate is always stored, so the invoice keeps the plate it was issued with.
  tractor_id       text references public.vehicles (id) on delete set null,
  tractor_plate    text not null check (btrim(tractor_plate) <> ''),
  trailer_id       text references public.vehicles (id) on delete set null,
  trailer_plate    text not null default '',

  -- The load this invoice is for, or null when the details were entered by hand.
  -- The details are copied onto the invoice either way, so later changes to the load don't alter it.
  load_id          text references public.loads (id) on delete set null,
  loading_place    text not null check (btrim(loading_place) <> ''),
  loading_date     date,
  unloading_place  text not null check (btrim(unloading_place) <> ''),
  unloading_date   date,
  cargo            text not null default '',
  weight_kg        int check (weight_kg between 0 and 60000),

  amount_eur       numeric(12, 2) not null check (amount_eur >= 0),
  -- Net amount above; VAT is one of the three rates the company uses.
  vat_percent      int not null default 0 check (vat_percent in (0, 5, 18)),
  -- Any additional information, printed on the invoice.
  description      text not null default '' check (length(description) <= 1000),

  created_at       timestamptz not null default now(),
  created_by       uuid default auth.uid() references auth.users (id) on delete set null,

  constraint invoices_due_date check (due_date = issue_date + payment_days),
  constraint invoices_trailer_plate check (trailer_id is null or btrim(trailer_plate) <> '')
);

create unique index invoices_number_key on public.invoices (upper(number));
create index invoices_client_idx on public.invoices (client_id);
create index invoices_load_idx on public.invoices (load_id);
create index invoices_issue_date_idx on public.invoices (issue_date desc);

alter table public.invoices enable row level security;

create policy "invoice staff read invoices" on public.invoices for select to authenticated using ((select public.can_use_invoices()));
create policy "invoice staff add invoices" on public.invoices for insert to authenticated with check ((select public.can_use_invoices()));
create policy "invoice staff edit invoices" on public.invoices for update to authenticated
  using ((select public.can_use_invoices())) with check ((select public.can_use_invoices()));
create policy "invoice staff delete invoices" on public.invoices for delete to authenticated using ((select public.can_use_invoices()));

revoke all on public.invoices from anon;
grant select, insert, update, delete on public.invoices to authenticated;
