-- The order people drag their lists into. Null means never moved.
do $$
declare t text;
begin
  foreach t in array array['education', 'publications', 'activities', 'updates', 'labs', 'lab_tasks', 'recommenders'] loop
    execute format('alter table public.%I add column position integer', t);
  end loop;
end $$;

-- Saves a whole order at once. It runs as the caller, so row level security applies.
create function public.reorder_items(item_table text, ids uuid[]) returns void
language plpgsql set search_path = ''
as $$
begin
  if item_table not in ('education', 'publications', 'activities', 'updates', 'labs', 'lab_tasks', 'recommenders') then
    raise exception 'Unknown table';
  end if;
  execute format(
    'update public.%I as item set position = place.n
       from unnest($1) with ordinality as place(id, n)
      where item.id = place.id and item.position is distinct from place.n', item_table)
  using ids;
end $$;

revoke execute on function public.reorder_items(text, uuid[]) from public, anon;
grant execute on function public.reorder_items(text, uuid[]) to authenticated;
