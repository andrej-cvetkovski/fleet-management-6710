-- Fleet Management: admins can change loads too, not only dispatchers.
-- Run once in the Supabase SQL editor, after 0002_loads.sql. Safe to re-run; it changes no data.

create or replace function public.can_edit_loads()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where id = (select auth.uid()) and role in ('dispatcher', 'admin'));
$$;

revoke execute on function public.can_edit_loads() from public, anon;
grant execute on function public.can_edit_loads() to authenticated;

drop policy if exists "dispatchers add loads" on public.loads;
drop policy if exists "dispatchers edit loads" on public.loads;
drop policy if exists "dispatchers delete loads" on public.loads;
drop policy if exists "dispatchers record road updates" on public.road_events;
drop policy if exists "editors add loads" on public.loads;
drop policy if exists "editors edit loads" on public.loads;
drop policy if exists "editors delete loads" on public.loads;
drop policy if exists "editors record road updates" on public.road_events;

create policy "editors add loads" on public.loads for insert to authenticated with check ((select public.can_edit_loads()));
create policy "editors edit loads" on public.loads for update to authenticated
  using ((select public.can_edit_loads())) with check ((select public.can_edit_loads()));
create policy "editors delete loads" on public.loads for delete to authenticated using ((select public.can_edit_loads()));
create policy "editors record road updates" on public.road_events for insert to authenticated
  with check ((select public.can_edit_loads()));

-- Same status rules as before; only the permission check changes.
create or replace function public.apply_road_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  current_phase text;
  previous_at timestamptz;
  allowed text[];
begin
  -- Row-level security already refuses everyone else; this gives them a clear message.
  -- (auth.uid() is empty in the SQL editor, where the seed runs.)
  if (select auth.uid()) is not null and not public.can_edit_loads() then
    raise exception 'Only dispatchers and admins can record road updates.' using errcode = '42501';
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

drop function if exists public.is_dispatcher();
