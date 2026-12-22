-- The owner, 23 Dec 2026: when a café does not answer an event request in time, the community's
-- organisers and co-hosts are told. Written when public.lapse_event_requests writes the lapse down,
-- in the way of 20261223190000_notifications.sql: once per request, a repeating proposal once, and
-- not when it lapsed more than a day ago. This file can be applied again.
--
-- A new time or café that lapses leaves the event confirmed, as it was.
create or replace function private.tell_event_lapsed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'community', 'The request for ' || e.title || ' has lapsed',
    k.name || ' did not answer in time. Try another time or another café.',
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'lapsed', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)),
    new.answer_by)
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
   where e.id = new.event_id;
  return null;
end;
$$;
revoke all on function private.tell_event_lapsed() from public, anon, authenticated;

create or replace trigger event_requests_lapsed_tell
  after update of status on public.event_requests
  for each row when (old.status = 'open' and new.status = 'lapsed')
  execute function private.tell_event_lapsed();
