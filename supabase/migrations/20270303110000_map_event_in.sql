-- The event's own card on a café's page says "You're in" once the host has recorded the person, as the event's page does
-- (docs/contracts/events-access.md, door.md). Only the person's own, and only looked up once the door is open: nobody can be
-- recorded before, and the map is read each time the app opens.
do $$
declare
  c_was constant text := $q$               'mine', private.my_place(ev, (select auth.uid())),
$q$;
  v_body text := pg_get_functiondef('public.explore_cafes'::regproc);
begin
  if array_length(string_to_array(v_body, c_was), 1) is distinct from 2 then
    raise exception 'explore_cafes does not have the line exactly once';
  end if;
  execute replace(v_body, c_was, c_was || $q$               'in', case when ev.starts_at <= now() + interval '30 minutes' then exists (
                 select 1 from public.event_attendance a where a.event_id = ev.id and a.user_id = (select auth.uid())) else false end,
$q$);
end $$;
