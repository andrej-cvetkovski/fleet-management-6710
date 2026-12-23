-- Fleet Management: documents are only tracked for our own vehicles, not subcontractors'.
-- Run once in the Supabase SQL editor, after 0005_documents.sql. Safe to re-run.
-- Clears the document dates of subcontractor vehicles and refuses new ones.

update public.vehicles
set registration_expiry = null, cmr_expiry = null, extinguisher_expiry = null,
    license_kind = null, license_expiry = null, tachograph_date = null, tachograph_expiry = null
where ownership = 'subcontractor';

alter table public.vehicles drop constraint if exists vehicles_own_documents;
alter table public.vehicles add constraint vehicles_own_documents check (
  ownership = 'own'
  or (registration_expiry is null and cmr_expiry is null and extinguisher_expiry is null
      and license_kind is null and license_expiry is null and tachograph_date is null and tachograph_expiry is null)
);
