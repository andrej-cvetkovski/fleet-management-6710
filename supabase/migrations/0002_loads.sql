-- Fleet Management: loads and road updates.
-- Run once in the Supabase SQL editor, after 0001_schema.sql. Safe to re-run (it recreates these two tables).
--
-- Everyone on the staff can see loads. Only dispatchers can add or edit loads and record road updates.

drop table if exists public.road_events cascade;
drop table if exists public.loads cascade;
drop function if exists public.is_dispatcher();
drop function if exists public.apply_road_event();
drop function if exists public.protect_load_phase();

create function public.is_dispatcher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where id = (select auth.uid()) and role = 'dispatcher');
$$;

/* ------------------------------------------------------------------ Loads */

create table public.loads (
  id             text primary key default gen_random_uuid()::text,
  reference      text not null check (btrim(reference) <> ''),
  client_id      text not null references public.clients (id) on delete restrict,
  tractor_id     text references public.vehicles (id) on delete set null,
  trailer_id     text references public.vehicles (id) on delete set null,
  driver_id      text references public.drivers (id) on delete set null,
  cargo          text not null default '',
  weight_kg      int check (weight_kg between 0 and 60000),
  price_eur      numeric(10, 2) check (price_eur >= 0),
  -- [{ kind: 'loading' | 'unloading', place: { city, country, region, lat, lng }, address, plannedAt }]
  stops          jsonb not null check (
                   jsonb_typeof(stops) = 'array'
                   and jsonb_path_exists(stops, '$[*] ? (@.kind == "loading")')
                   and jsonb_path_exists(stops, '$[*] ? (@.kind == "unloading")')
                 ),
  notes          text not null default '',
  phase          text not null default 'planned'
                   check (phase in ('planned', 'driving', 'resting', 'at_border', 'delivered', 'cancelled')),
  last_event_at  timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid default auth.uid() references auth.users (id) on delete set null
);

create unique index loads_reference_key on public.loads (upper(reference));
create index loads_driver_idx on public.loads (driver_id);
create index loads_client_idx on public.loads (client_id);

/* ------------------------------------------------------------------ Road updates */

create table public.road_events (
  id          text primary key default gen_random_uuid()::text,
  load_id     text not null references public.loads (id) on delete cascade,
  kind        text not null check (kind in ('departed', 'position', 'break', 'resumed', 'at_border', 'border_crossed', 'unloaded', 'cancelled')),
  at          timestamptz not null,
  -- { city, country, region, lat, lng } or null
  place       jsonb check (place is null or jsonb_typeof(place) = 'object'),
  note        text not null default '',
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,

  constraint road_events_place_needed check (kind not in ('position', 'at_border', 'border_crossed') or place is not null)
);

create index road_events_load_idx on public.road_events (load_id, at);

/* ------------------------------------------------------------------ Status rules */

-- A load's phase changes only through road updates, and only along the allowed steps.
-- Same table as NEXT_EVENTS / PHASE_AFTER in src/app/features/loads/load.model.ts.
create function public.apply_road_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  current_phase text;
  previous_at timestamptz;
  allowed text[];
begin
  -- Row-level security already refuses non-dispatchers; this gives them a clear message.
  -- (auth.uid() is empty in the SQL editor, where the seed runs.)
  if (select auth.uid()) is not null and not public.is_dispatcher() then
    raise exception 'Only dispatchers can record road updates.' using errcode = '42501';
  end if;

  select phase, last_event_at into current_phase, previous_at
  from public.loads where id = new.load_id for update;
  if current_phase is null then
    raise exception 'This load no longer exists.';
  end if;

  allowed := case current_phase
    when 'planned'   then array['departed', 'cancelled']
    when 'driving'   then array['position', 'break', 'at_border', 'unloaded']
    when 'resting'   then array['resumed', 'unloaded']
    when 'at_border' then array['border_crossed']
    else array[]::text[]
  end;

  if not (new.kind = any (allowed)) then
    raise exception 'This update (%) is not possible while the load is %.', new.kind, replace(current_phase, '_', ' ');
  end if;
  if previous_at is not null and new.at < previous_at then
    raise exception 'The time is before the previous update.';
  end if;
  if new.at > now() + interval '5 minutes' then
    raise exception 'The time is in the future.';
  end if;

  update public.loads
  set phase = case new.kind
                when 'break' then 'resting'
                when 'at_border' then 'at_border'
                when 'unloaded' then 'delivered'
                when 'cancelled' then 'cancelled'
                else 'driving'
              end,
      last_event_at = new.at
  where id = new.load_id;

  return new;
end;
$$;

create trigger road_events_apply
  before insert on public.road_events
  for each row execute function public.apply_road_event();

-- Editing a load (route, truck, notes…) can't change its phase; new loads always start as planned.
create function public.protect_load_phase()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.phase := 'planned';
    new.last_event_at := null;
  elsif pg_trigger_depth() = 1 then
    -- A direct update (not one made by apply_road_event above).
    new.phase := old.phase;
    new.last_event_at := old.last_event_at;
  end if;
  return new;
end;
$$;

create trigger loads_protect_phase
  before insert or update on public.loads
  for each row execute function public.protect_load_phase();

/* ------------------------------------------------------------------ Access */

alter table public.loads enable row level security;
alter table public.road_events enable row level security;

create policy "staff read loads" on public.loads for select to authenticated using ((select public.is_staff()));
create policy "dispatchers add loads" on public.loads for insert to authenticated with check ((select public.is_dispatcher()));
create policy "dispatchers edit loads" on public.loads for update to authenticated
  using ((select public.is_dispatcher())) with check ((select public.is_dispatcher()));
create policy "dispatchers delete loads" on public.loads for delete to authenticated using ((select public.is_dispatcher()));

create policy "staff read road updates" on public.road_events for select to authenticated using ((select public.is_staff()));
create policy "dispatchers record road updates" on public.road_events for insert to authenticated
  with check ((select public.is_dispatcher()));

revoke all on public.loads, public.road_events from anon;
revoke execute on function public.is_dispatcher() from public, anon;
grant execute on function public.is_dispatcher() to authenticated;

grant select, insert, update, delete on public.loads to authenticated;
grant select, insert on public.road_events to authenticated;

/* ------------------------------------------------------------------ Live updates */

-- Viewers see a dispatcher's updates without reloading the page (Supabase Realtime, still filtered by the policies above).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'loads') then
    alter publication supabase_realtime add table public.loads;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'road_events') then
    alter publication supabase_realtime add table public.road_events;
  end if;
end;
$$;
