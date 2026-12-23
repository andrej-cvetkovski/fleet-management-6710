-- Fleet Management: more documents to track.
-- Run once in the Supabase SQL editor, after 0004_maintenance_and_invoices.sql. Safe to re-run.
--
--   Trucks (tractor units): transport license (international or domestic) and tachograph (done / next).
--   CMR insurance is for trucks only: trailers' CMR dates are cleared.
--   The company's own international and domestic transport licenses.
-- Everyone on the staff can see them; maintenance and admins change them (can_edit_vehicles(), from 0004).

/* ------------------------------------------------------------------ Truck documents */

alter table public.vehicles add column if not exists license_kind text check (license_kind in ('international', 'domestic'));
alter table public.vehicles add column if not exists license_expiry date;
alter table public.vehicles add column if not exists tachograph_date date;
alter table public.vehicles add column if not exists tachograph_expiry date;

update public.vehicles
set cmr_expiry = null, license_kind = null, license_expiry = null, tachograph_date = null, tachograph_expiry = null
where type = 'trailer';

alter table public.vehicles drop constraint if exists vehicles_truck_documents;
alter table public.vehicles add constraint vehicles_truck_documents check (
  type = 'tractor'
  or (cmr_expiry is null and license_kind is null and license_expiry is null and tachograph_date is null and tachograph_expiry is null)
);

alter table public.vehicles drop constraint if exists vehicles_tachograph_order;
alter table public.vehicles add constraint vehicles_tachograph_order check (
  tachograph_date is null or tachograph_expiry is null or tachograph_expiry > tachograph_date
);

/* ------------------------------------------------------------------ Company licenses */

create table if not exists public.company_documents (
  id      text primary key check (id in ('international_license', 'domestic_license')),
  expiry  date
);

insert into public.company_documents (id) values ('international_license'), ('domestic_license')
on conflict (id) do nothing;

alter table public.company_documents enable row level security;

drop policy if exists "staff read company documents" on public.company_documents;
drop policy if exists "editors edit company documents" on public.company_documents;

create policy "staff read company documents" on public.company_documents for select to authenticated
  using ((select public.is_staff()));
-- The two rows always exist: they can only be updated, not added or deleted.
create policy "editors edit company documents" on public.company_documents for update to authenticated
  using ((select public.can_edit_vehicles())) with check ((select public.can_edit_vehicles()));

revoke all on public.company_documents from anon;
grant select, update on public.company_documents to authenticated;
