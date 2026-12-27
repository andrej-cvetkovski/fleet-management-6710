-- Fleet Management: a wrong road update can be corrected.
-- Run once in the Supabase SQL editor, after 0007. Safe to re-run; it changes no data.
--
-- * The time, place and note of any update can be changed, as long as the updates stay in order.
-- * The latest update can be removed, which puts the load back in the status it had before.
-- What happened (the kind) never changes: undo the update and record the right one.

grant update, delete on public.road_events to authenticated;

drop policy if exists "editors correct road updates" on public.road_events;
drop policy if exists "editors undo road updates" on public.road_events;
create policy "editors correct road updates" on public.road_events for update to authenticated
  using ((select public.can_edit_loads())) with check ((select public.can_edit_loads()));
create policy "editors undo road updates" on public.road_events for delete to authenticated
  using ((select public.can_edit_loads()));

/* ------------------------------------------------------------------ Changing an update */

create or replace function public.correct_road_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  previous_at timestamptz;
  next_at timestamptz;
begin
  if new.id <> old.id or new.load_id <> old.load_id or new.kind <> old.kind then
    raise exception 'Only the time, place and note of an update can be changed.';
  end if;
  new.created_at := old.created_at;
  -- Empty only when the account that recorded it is deleted.
  if new.created_by is not null then
    new.created_by := old.created_by;
  end if;

  -- One change to a load at a time.
  perform 1 from public.loads where id = old.load_id for update;

  select max(at) into previous_at from public.road_events
  where load_id = old.load_id and (at, created_at) < (old.at, old.created_at);
  select min(at) into next_at from public.road_events
  where load_id = old.load_id and (at, created_at) > (old.at, old.created_at);

  if new.at < previous_at then
    raise exception 'The time is before the previous update.';
  end if;
  if new.at > next_at then
    raise exception 'The time is after the next update.';
  end if;
  if new.at > now() + interval '5 minutes' then
    raise exception 'The time is in the future.';
  end if;

  if next_at is null then
    update public.loads set last_event_at = new.at where id = old.load_id;
  end if;
  return new;
end;
$$;

drop trigger if exists road_events_correct on public.road_events;
create trigger road_events_correct
  before update on public.road_events
  for each row execute function public.correct_road_event();

/* ------------------------------------------------------------------ Undoing the latest update */

create or replace function public.undo_road_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  before_it record;
begin
  perform 1 from public.loads where id = old.load_id for update;
  if not found then
    return old; -- The whole load is being deleted, and its updates with it.
  end if;

  if exists (
    select 1 from public.road_events
    where load_id = old.load_id and (at, created_at) > (old.at, old.created_at)
  ) then
    raise exception 'Only the latest update can be undone.';
  end if;

  select kind, at into before_it from public.road_events
  where load_id = old.load_id and id <> old.id
  order by at desc, created_at desc limit 1;

  -- Same table as PHASE_AFTER in src/app/features/loads/load.model.ts.
  update public.loads
  set phase = case
                when before_it.kind is null then 'planned'
                when before_it.kind = 'break' then 'resting'
                when before_it.kind = 'at_border' then 'at_border'
                when before_it.kind = 'unloaded' then 'delivered'
                when before_it.kind = 'cancelled' then 'cancelled'
                else 'driving'
              end,
      last_event_at = before_it.at
  where id = old.load_id;
  return old;
end;
$$;

drop trigger if exists road_events_undo on public.road_events;
create trigger road_events_undo
  before delete on public.road_events
  for each row execute function public.undo_road_event();
