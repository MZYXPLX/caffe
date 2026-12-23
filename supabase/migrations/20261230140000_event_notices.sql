-- The notices about events. Each person's own access decides: a verified person reads the café, somebody
-- who is not verified the day and private.shown_area, and nobody hears of an event that is not available
-- to them. A push never says where (docs/contracts/pushes.md). A new event names its neighbourhood for
-- everybody, as before, and the city for who is locked where private.area_tells.
--
-- Replaced, otherwise as they were in their newest versions: private.tell_events, tell_rsvp,
-- tell_event_answer, tell_events_soon, tell_event_lapsed and tell_announcement.

-- "Walk in" is over soon, so the push is too.
insert into private.notice_kinds (kind, switch, channel, urgent, lasts)
values ('walk_in', null, 'work', true, '30 minutes');

-- "Thu 31 Dec".
create function private.day_text(p_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select split_part(private.when_text(p_at), ',', 1)
$$;

-- "December read, Thu 31 Dec, in Gulberg III. Verify to see where."
create function private.where_locked(p_event public.events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.shown_title(p_event, 'locked') || ', ' || private.day_text(p_event.starts_at) || ', in '
         || private.shown_area(p_event, 'locked') || '. Verify to see where.'
$$;

create or replace function private.tell_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The café said yes: the community's members. Its organisers hear it from private.tell_event_answer.
  perform private.tell(m.user_id, 'community', c.name || ' has a new event',
    case a.access when 'full' then e.title || ', ' || private.when_text(e.starts_at) || ', in ' || k.area || '.'
      else private.where_locked(v) end,
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'new_event:' || e.run,
    p_push_body => case a.access when 'full' then e.title || ', ' || private.when_text(e.starts_at) || '.'
      else private.shown_title(v, a.access) || ', ' || private.day_text(e.starts_at) || '.' end)
    from (
      select distinct on (coalesce(n.series_id, n.id)) n.*, coalesce(n.series_id, n.id) as run
        from new_rows n join old_rows o on o.id = n.id
       where o.status = 'requested' and n.status = 'confirmed'
       order by coalesce(n.series_id, n.id), n.starts_at, n.id
    ) e
    join public.communities c on c.id = e.community_id
    join public.cafes k on k.id = e.cafe_id
    join public.community_members m on m.community_id = e.community_id
    join public.events v on v.id = e.id
    cross join lateral (select private.event_access(m.user_id, v) as access) a
   where a.access <> 'none' and not exists (select 1 from public.community_roles r
                      where r.community_id = e.community_id and r.user_id = m.user_id);

  -- A new time or café: everyone going, waiting or asking. Organisers hear the café's answer.
  perform private.tell(p.user_id, 'event', private.shown_title(v, a.access) || ' has moved',
    case a.access when 'full' then 'It is now ' || private.when_text(n.starts_at) || ' at ' || k.name || '.'
        else 'It is now ' || private.day_text(n.starts_at) || ', in ' || private.shown_area(v, a.access) || '. Verify to see where.' end
      || case p.status when 'going' then ' You keep your place.' else '' end,
    jsonb_build_object('screen', 'event', 'eventId', n.id),
    'moved:' || n.id || ':' || private.epoch(clock_timestamp()),
    p_push_body => 'It is now ' || case a.access when 'full' then private.when_text(n.starts_at)
        else private.day_text(n.starts_at) end || '.'
      || case when n.cafe_id is distinct from o.cafe_id then ' The café has changed.' else '' end
      || case p.status when 'going' then ' You keep your place.' else '' end)
    from new_rows n
    join old_rows o on o.id = n.id
    join public.cafes k on k.id = n.cafe_id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
    join public.events v on v.id = n.id
    cross join lateral (select private.event_access(p.user_id, v) as access) a
   where a.access <> 'none' and o.status = 'confirmed' and n.status = 'confirmed' and n.ends_at > now()
     and (n.cafe_id, n.starts_at, n.ends_at) is distinct from (o.cafe_id, o.starts_at, o.ends_at)
     and not exists (select 1 from public.community_roles r
                      where r.community_id = n.community_id and r.user_id = p.user_id);

  -- What the organiser wrote can name the café. Also when the team hides the community, with its events.
  perform private.tell(p.user_id, 'event', private.shown_title(v, a.access) || ' is cancelled',
    coalesce(case a.access when 'full' then nullif(btrim(n.cancel_reason), '') end, 'The organisers cancelled this event.'),
    jsonb_build_object('screen', 'event', 'eventId', n.id), 'cancelled:' || n.id,
    p_push_body => 'The organisers cancelled this event.')
    from new_rows n
    join old_rows o on o.id = n.id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
    join public.events v on v.id = n.id
    cross join lateral (select private.audience_access(p.user_id, v) as access) a
   where a.access <> 'none' and o.status = 'confirmed' and n.status = 'cancelled' and n.ends_at > now()
     and p.user_id is distinct from n.cancelled_by;
  return null;
end;
$$;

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
  v_title text;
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

  v_title := private.shown_title(v_event, private.event_access(new.user_id, v_event));

  if new.status = 'pending' then
    perform private.tell(r.user_id, 'organiser', 'Someone wants to join ' || private.shown_title(v_event, private.event_access(r.user_id, v_event)),
      'They are waiting for your answer.',
      jsonb_build_object('screen', 'joinRequests', 'communityId', v_event.community_id, 'eventId', v_event.id),
      -- One a day for each person and event, however often they ask again. Who asked is not named.
      'asked:' || v_event.id || ':' || md5(v_event.id::text || new.user_id::text)
        || ':' || private.lahore_date(now()))
      from public.community_roles r
     where r.community_id = v_event.community_id and r.user_id <> new.user_id;
  elsif private.event_access(new.user_id, v_event) = 'none' then
    -- To somebody the event is not there for, there is nothing to tell.
    return null;
  elsif v_was = 'waitlist' and new.status = 'going' then
    -- Put on the waitlist and moved up in one go: only the place is news.
    delete from public.notifications n
     where n.user_id = new.user_id and n.source_key = 'queued:' || v_event.id || ':' || v_now;
    perform private.tell(new.user_id, 'event', 'You have a place at ' || v_title,
      'A place opened. You are going.', v_target,
      'place:' || v_event.id || ':' || private.epoch(new.updated_at));
  elsif v_was = 'pending' and new.status = 'going' then
    perform private.tell(new.user_id, 'event', 'You are going to ' || v_title,
      case private.event_access(new.user_id, v_event)
        when 'full' then private.when_text(v_event.starts_at) || ' at ' || c.name || '.' else private.where_locked(v_event) end, v_target,
      'answer:' || v_event.id || ':' || private.epoch(new.updated_at),
      p_push_body => case private.event_access(new.user_id, v_event)
        when 'full' then private.when_text(v_event.starts_at) else private.day_text(v_event.starts_at) end || '.')
      from public.cafes c where c.id = v_event.cafe_id;
  elsif v_was = 'pending' and new.status = 'waitlist' then
    perform private.tell(new.user_id, 'event', v_title || ' is full', 'You are on the waitlist.',
      v_target, 'queued:' || v_event.id || ':' || v_now);
  elsif v_was = 'pending' and new.status = 'declined' then
    perform private.tell(new.user_id, 'event', v_title || ' could not take you',
      'The organisers could not give you a place.', v_target,
      'answer:' || v_event.id || ':' || private.epoch(new.updated_at));
  end if;
  return null;
end;
$$;

create or replace function private.tell_event_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'community',
    case a.access when 'full' then k.name else 'The café' end || case new.status when 'accepted' then ' accepted ' else ' declined ' end
      || private.shown_title(e, a.access),
    case
      when new.kind = 'new' and new.status = 'accepted' then 'It is on your community''s page now.'
      when new.kind = 'new' then case when new.reason is null then 'The café gave no reason.'
        when a.access = 'full' then new.reason else 'Verify to read why.' end
      when new.status = 'accepted' then 'The new time is ' || private.when_text(new.starts_at) || '.'
      else 'The event stays as it was.'
    end,
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'cafe_answer', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)),
    p_push_title => 'The café ' || case new.status when 'accepted' then 'accepted ' else 'declined ' end || private.shown_title(e, a.access),
    p_push_body => case when new.kind = 'new' and new.status <> 'accepted' then 'Open the app to see why.' end)
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
    cross join lateral (select private.event_access(r.user_id, e) as access) a
   where e.id = new.event_id
     and r.user_id is distinct from (select f.user_id from public.cafe_staff f where f.id = new.answered_by);
  return null;
end;
$$;

create or replace function private.tell_event_lapsed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'community', 'The request for ' || private.shown_title(e, a.access) || ' has lapsed',
    case a.access when 'full' then k.name else 'The café' end || ' did not answer in time. Try another time or another café.',
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'lapsed', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)),
    new.answer_by)
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
    cross join lateral (select private.event_access(r.user_id, e) as access) a
   where e.id = new.event_id;
  return null;
end;
$$;

create or replace function private.tell_events_soon()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(p.user_id, 'event',
    m.name || case a.access when 'full' then ' at ' || c.name else '' end || ', '
      || split_part(private.when_text(e.starts_at), ', ', 2),
    case a.access when 'full' then 'Show your code at the counter.' else 'Verify to see where, and to be let in.' end,
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'event_soon:' || e.id,
    p_push_title => m.name || ', ' || split_part(private.when_text(e.starts_at), ', ', 2),
    p_push_body => case a.access when 'full' then 'Show your code at the counter.' else 'Open the app to read more.' end)
    from public.events e
    join public.communities m on m.id = e.community_id
    join public.cafes c on c.id = e.cafe_id
    join public.event_rsvps p on p.event_id = e.id and p.status = 'going'
    cross join lateral (select private.event_access(p.user_id, e) as access) a
   where a.access <> 'none' and e.status = 'confirmed' and e.starts_at > now() and e.starts_at <= now() + interval '3 hours'
     and p.updated_at <= e.starts_at - interval '3 hours'
     and not exists (select 1 from public.notifications n
                      where n.user_id = p.user_id and n.source_key = 'event_soon:' || e.id)
$$;

create or replace function private.tell_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n where n.source_key = 'announcement:' || old.id;
  elsif tg_op = 'UPDATE' then
    if new.deleted_at is not null then
      delete from public.notifications n where n.source_key = 'announcement:' || old.id;
    end if;
  elsif new.deleted_at is null then
    perform private.tell(m.user_id, 'community', 'An announcement from ' || c.name,
      case when private.announcement_hidden(m.user_id, new) then 'It says where an event is. Verify to read it.' else new.text end,
      case when new.event_id is null then jsonb_build_object('screen', 'community', 'communityId', c.id)
        else jsonb_build_object('screen', 'event', 'eventId', new.event_id) end,
      'announcement:' || new.id, new.created_at)
      from public.communities c
      join public.community_members m on m.community_id = c.id
     where c.id = new.community_id and m.user_id <> new.author_id and private.announcement_there(m.user_id, new);
  end if;
  return null;
end;
$$;

-- The notices a person has that say more than they may know now: about an event that is not available to
-- them, or with the café in it. A null person: everybody. Deleting one also stops a push that waits.
create function private.forget_event_notices(p_user uuid)
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.notifications n
     where (p_user is null or n.user_id = p_user)
       and (
         exists (
           select 1 from public.events e
            where n.target ->> 'eventId' = e.id::text and n.target ->> 'screen' = 'event' and n.kind <> 'walk_in'
              and case private.audience_access(n.user_id, e)
                    when 'none' then true
                    when 'locked' then split_part(n.source_key, ':', 1) in ('new_event', 'moved', 'answer', 'event_soon')
                                       or private.gives_away(n.title || ' | ' || n.body, e.cafe_id)
                    else false end)
         or (split_part(n.source_key, ':', 1) in ('cafe_answer', 'lapsed') and not private.is_verified(n.user_id))
         or (split_part(n.source_key, ':', 1) = 'announcement' and exists (
           select 1 from public.announcements a
            where n.source_key = 'announcement:' || a.id and private.announcement_hidden(n.user_id, a))))
    returning 1
  )
  select count(*)::integer from gone
$$;

revoke all on function
  private.day_text(timestamptz), private.where_locked(public.events), private.forget_event_notices(uuid)
  from public, anon, authenticated;

-- Those that were there before this rule.
select private.forget_event_notices(null);
