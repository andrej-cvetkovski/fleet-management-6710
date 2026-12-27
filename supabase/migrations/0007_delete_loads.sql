-- Fleet Management: only loads that were never on the road can be deleted.
-- Run once in the Supabase SQL editor, after 0006. Safe to re-run; it changes no data.
--
-- The road updates of a load are also its driver's driving time. Deleting a driven load would
-- make the driver look more rested than they are. (Who may delete is set in 0003: can_edit_loads().)

create or replace function public.protect_driven_loads()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- auth.uid() is empty in the SQL editor, where sample data may be cleaned up freely.
  if (select auth.uid()) is not null and old.phase not in ('planned', 'cancelled') then
    raise exception 'Only planned or cancelled loads can be deleted.';
  end if;
  return old;
end;
$$;

drop trigger if exists loads_protect_driven on public.loads;
create trigger loads_protect_driven
  before delete on public.loads
  for each row execute function public.protect_driven_loads();
