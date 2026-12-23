-- What a push says on a locked screen, where anyone can read it: never where an event is, never what a
-- person or a café wrote, and nothing about a suspension. The list in the app (7.8) says the whole of
-- it as before, with one change: a new event names its neighbourhood, not its café, because the
-- community's members are told and not all of them are verified (the owner, 23 Dec 2026).
--
-- Replaced, otherwise as they were in their newest versions: private.tell_events, tell_rsvp,
-- tell_event_answer and tell_events_soon.

insert into private.push_words (key_start, push_title, push_body) values
  ('reply', null, 'Open the app to read it.'),
  ('announcement', null, 'Open the app to read it.'),
  ('lapsed', null, 'The café did not answer in time.'),
  ('community_request', null, 'Open the app to read the answer.'),
  ('page_photo', null, 'Open the app to see why.'),
  ('page_prompt', null, 'Open the app to see why.'),
  ('suspended', 'A message from the Commotion team', 'Open the app to read it.'),
  ('suspension_lifted', 'A message from the Commotion team', 'Open the app to read it.');

-- As in 20261223190000_notifications.sql.
create or replace function private.tell_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The café said yes: the community's members. Its organisers hear it from private.tell_event_answer.
  perform private.tell(m.user_id, 'community', c.name || ' has a new event',
    e.title || ', ' || private.when_text(e.starts_at) || ', in ' || k.area || '.',
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'new_event:' || e.run,
    p_push_body => e.title || ', ' || private.when_text(e.starts_at) || '.')
    from (
      select distinct on (coalesce(n.series_id, n.id)) n.*, coalesce(n.series_id, n.id) as run
        from new_rows n join old_rows o on o.id = n.id
       where o.status = 'requested' and n.status = 'confirmed'
       order by coalesce(n.series_id, n.id), n.starts_at, n.id
    ) e
    join public.communities c on c.id = e.community_id
    join public.cafes k on k.id = e.cafe_id
    join public.community_members m on m.community_id = e.community_id
   where not exists (select 1 from public.community_roles r
                      where r.community_id = e.community_id and r.user_id = m.user_id);

  -- A new time or café: everyone going, waiting or asking. Organisers hear the café's answer.
  perform private.tell(p.user_id, 'event', n.title || ' has moved',
    'It is now ' || private.when_text(n.starts_at) || ' at ' || k.name || '.'
      || case p.status when 'going' then ' You keep your place.' else '' end,
    jsonb_build_object('screen', 'event', 'eventId', n.id),
    'moved:' || n.id || ':' || private.epoch(clock_timestamp()),
    p_push_body => 'It is now ' || private.when_text(n.starts_at) || '.'
      || case when n.cafe_id is distinct from o.cafe_id then ' The café has changed.' else '' end
      || case p.status when 'going' then ' You keep your place.' else '' end)
    from new_rows n
    join old_rows o on o.id = n.id
    join public.cafes k on k.id = n.cafe_id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
   where o.status = 'confirmed' and n.status = 'confirmed' and n.ends_at > now()
     and (n.cafe_id, n.starts_at, n.ends_at) is distinct from (o.cafe_id, o.starts_at, o.ends_at)
     and not exists (select 1 from public.community_roles r
                      where r.community_id = n.community_id and r.user_id = p.user_id);

  perform private.tell(p.user_id, 'event', n.title || ' is cancelled',
    coalesce(nullif(btrim(n.cancel_reason), ''), 'The organisers cancelled this event.'),
    jsonb_build_object('screen', 'event', 'eventId', n.id), 'cancelled:' || n.id,
    p_push_body => 'The organisers cancelled this event.')
    from new_rows n
    join old_rows o on o.id = n.id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
   where o.status = 'confirmed' and n.status = 'cancelled' and n.ends_at > now()
     and p.user_id is distinct from n.cancelled_by;
  return null;
end;
$$;

-- As in 20261224140000_review_followups.sql.
create or replace function private.tell_rsvp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was text;
  v_event public.events;
  v_target jsonb := jsonb_build_object('screen', 'event', 'eventId', new.event_id);
  v_now constant text := private.epoch(now());
begin
  if tg_op = 'UPDATE' then
    v_was := old.status::text;
  end if;
  if v_was is not distinct from new.status::text then
    return null;
  end if;
  select e.* into v_event from public.events e where e.id = new.event_id;
  if v_event.status <> 'confirmed' or v_event.starts_at <= now() then
    return null;
  end if;

  if new.status = 'pending' then
    perform private.tell(r.user_id, 'organiser', 'Someone wants to join ' || v_event.title,
      'They are waiting for your answer.',
      jsonb_build_object('screen', 'joinRequests', 'communityId', v_event.community_id, 'eventId', v_event.id),
      -- One a day for each person and event, however often they ask again. Who asked is not named.
      'asked:' || v_event.id || ':' || md5(v_event.id::text || new.user_id::text)
        || ':' || private.lahore_date(now()))
      from public.community_roles r
     where r.community_id = v_event.community_id and r.user_id <> new.user_id;
  elsif v_was = 'waitlist' and new.status = 'going' then
    -- Put on the waitlist and moved up in one go: only the place is news.
    delete from public.notifications n
     where n.user_id = new.user_id and n.source_key = 'queued:' || v_event.id || ':' || v_now;
    perform private.tell(new.user_id, 'event', 'You have a place at ' || v_event.title,
      'A place opened. You are going.', v_target,
      'place:' || v_event.id || ':' || private.epoch(new.updated_at));
  elsif v_was = 'pending' and new.status = 'going' then
    perform private.tell(new.user_id, 'event', 'You are going to ' || v_event.title,
      private.when_text(v_event.starts_at) || ' at ' || c.name || '.', v_target,
      'answer:' || v_event.id || ':' || private.epoch(new.updated_at),
      p_push_body => private.when_text(v_event.starts_at) || '.')
      from public.cafes c where c.id = v_event.cafe_id;
  elsif v_was = 'pending' and new.status = 'waitlist' then
    perform private.tell(new.user_id, 'event', v_event.title || ' is full', 'You are on the waitlist.',
      v_target, 'queued:' || v_event.id || ':' || v_now);
  elsif v_was = 'pending' and new.status = 'declined' then
    perform private.tell(new.user_id, 'event', v_event.title || ' could not take you',
      'The organisers could not give you a place.', v_target,
      'answer:' || v_event.id || ':' || private.epoch(new.updated_at));
  end if;
  return null;
end;
$$;

-- As in 20261223190000_notifications.sql.
create or replace function private.tell_event_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'community',
    k.name || case new.status when 'accepted' then ' accepted ' else ' declined ' end || e.title,
    case
      when new.kind = 'new' and new.status = 'accepted' then 'It is on your community''s page now.'
      when new.kind = 'new' then coalesce(new.reason, 'The café gave no reason.')
      when new.status = 'accepted' then 'The new time is ' || private.when_text(new.starts_at) || '.'
      else 'The event stays as it was.'
    end,
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'cafe_answer', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)),
    p_push_title => 'The café ' || case new.status when 'accepted' then 'accepted ' else 'declined ' end || e.title,
    p_push_body => case when new.kind = 'new' and new.status <> 'accepted' then 'Open the app to see why.' end)
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
   where e.id = new.event_id
     and r.user_id is distinct from (select f.user_id from public.cafe_staff f where f.id = new.answered_by);
  return null;
end;
$$;

-- As in 20261223210000_scheduled_jobs.sql.
create or replace function private.tell_events_soon()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(p.user_id, 'event',
    m.name || ' at ' || c.name || ', ' || split_part(private.when_text(e.starts_at), ', ', 2),
    'Show your code at the counter.',
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'event_soon:' || e.id,
    p_push_title => m.name || ', ' || split_part(private.when_text(e.starts_at), ', ', 2))
    from public.events e
    join public.communities m on m.id = e.community_id
    join public.cafes c on c.id = e.cafe_id
    join public.event_rsvps p on p.event_id = e.id and p.status = 'going'
   where e.status = 'confirmed' and e.starts_at > now() and e.starts_at <= now() + interval '3 hours'
     and p.updated_at <= e.starts_at - interval '3 hours'
     and not exists (select 1 from public.notifications n
                      where n.user_id = p.user_id and n.source_key = 'event_soon:' || e.id)
$$;
