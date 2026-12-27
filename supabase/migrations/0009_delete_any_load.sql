-- Fleet Management: any load can be deleted, also one that was on the road.
-- Run once in the Supabase SQL editor, after 0008. Safe to re-run; it changes no data.
--
-- Removes the rule from 0007. The app asks for confirmation first. The load's road updates are
-- deleted with it; invoices stay. Who may delete is still set in 0003: can_edit_loads().

drop trigger if exists loads_protect_driven on public.loads;
drop function if exists public.protect_driven_loads();
