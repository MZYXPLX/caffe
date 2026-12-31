-- What Home asks that no other call answers (docs/LAUNCH-FLOWS.md, flow 20; docs/contracts/home.md).
--
--   my_home   the neighbourhood the person set, the next event they go to or host, and whether this is their first day
--
-- Only about the caller. Where they are checked in and which friends are out are not in it: those are my_check_in and
-- friends_at_cafes, which nobody keeps a copy of.
create function public.my_home()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
  v_event jsonb;
begin
  -- As my_events has it: an event the person may not see is not there, and for somebody who is not verified it has the day
  -- and the neighbourhood, without the café. Where the café is goes with the café.
  select private.event_item(e, v_user, a.access)
         || jsonb_build_object('hosting', private.is_host(v_user, e.id),
              'place', case when a.access = 'full' then jsonb_build_object(
                         'lat', extensions.st_y(c.location::extensions.geometry),
                         'lon', extensions.st_x(c.location::extensions.geometry)) end)
    into v_event
    from (select r.event_id from public.event_rsvps r where r.user_id = v_user and r.status = 'going'
          union
          select o.id from public.community_roles m join public.events o on o.community_id = m.community_id
           where m.user_id = v_user) mine
    join public.events e on e.id = mine.event_id
    join public.cafes c on c.id = e.cafe_id
    cross join lateral (select private.event_access(v_user, e) as access) a
   where e.status = 'confirmed' and e.ends_at > now() and a.access <> 'none'
   order by e.starts_at, e.id
   limit 1;

  return jsonb_build_object(
    'area', (select s.home_area from private.person_settings s where s.user_id = v_user),
    'event', v_event,
    -- No card, visit, friend, event or community of their own yet (7.2).
    'first_day', v_event is null
      and not exists (select 1 from public.community_roles m where m.user_id = v_user)
      and not exists (select 1 from public.cards k where k.user_id = v_user)
      and not exists (select 1 from public.visits v where v.user_id = v_user and v.undone_at is null)
      and not exists (select 1 from private.check_ins k where k.user_id = v_user)
      and not exists (select 1 from private.kept_cafes k where k.user_id = v_user)
      and not exists (select 1 from private.friends f where v_user in (f.person_a, f.person_b))
      and not exists (select 1 from public.event_rsvps r where r.user_id = v_user and r.status = 'going'));
end;
$$;

revoke all on function public.my_home() from public, anon, authenticated, service_role;
grant execute on function public.my_home() to authenticated;
