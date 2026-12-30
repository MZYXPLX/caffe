-- Moving an event (docs/LAUNCH-FLOWS.md, flow 15.5; docs/contracts/posting-events.md). To a café with a punch card, or
-- to a new time at one: a request, and what was agreed stands until the answer. To a café without a card, or to a new
-- time at one: at once. Then what follows from an event that nobody was asked about: the hosts' list, and the message
-- to people going that does not count as the day's announcement.
--
-- Refusals of change_event are as before: CF011, CF016 in the last 3 hours before the start everywhere, CF164, 22023.

create or replace function public.change_event(
  p_event_id uuid,
  p_capacity integer default null,
  p_description text default null,
  p_cafe_id uuid default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_walk_ins boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_counting public.events;
  v_state public.event_status;
  v_open public.event_requests;
  v_description text := btrim(p_description, E' \t\r\n');
  v_cafe uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_moves boolean;
  -- Where and when is part of this call: it moves, or a request that waits is sent again.
  v_placed boolean;
  -- Nobody has to be asked.
  v_at_once boolean := false;
begin
  v_event := private.lock_event_as_organiser(p_event_id, false);
  v_state := private.event_state(v_event);
  if v_state not in ('confirmed', 'requested') then
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer change');
  end if;

  -- Before anything is compared: the answer would tell an organiser who is not verified where it is. The
  -- description they are shown can be empty because it names the café, so they do not write over it.
  if v_description is not null or p_cafe_id is not null or p_starts_at is not null or p_ends_at is not null then
    perform private.require_verified((select auth.uid()));
  end if;

  if p_capacity is not null then
    if p_capacity not between 4 and 60 then
      perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
    end if;
    -- Places taken, walk-ins included: what is gone from a very large capacity.
    v_counting := v_event;
    v_counting.capacity := 32000;
    if p_capacity < 32000 - public.places_left(v_counting) then
      perform private.refuse_event('22023', 'below_going', 'more people than that are going');
    end if;
  end if;
  perform private.check_event_text(v_description, 400, 'description');
  if v_description is distinct from v_event.description then
    perform private.check_words(v_description);
  end if;

  v_cafe := coalesce(p_cafe_id, v_event.cafe_id);
  v_start := coalesce(p_starts_at, v_event.starts_at);
  v_end := coalesce(p_ends_at, v_event.ends_at);
  v_moves := (v_cafe, v_start, v_end) is distinct from (v_event.cafe_id, v_event.starts_at, v_event.ends_at);
  v_placed := v_moves or (v_state = 'requested'
    and (p_cafe_id is not null or p_starts_at is not null or p_ends_at is not null));
  if v_placed then
    -- Held until the end: a café that gets its card at this moment is asked, or it is not.
    select not c.has_card into v_at_once from public.cafes c where c.id = v_cafe for share;
    v_at_once := coalesce(v_at_once, false);
  end if;

  select q.* into v_open from public.event_requests q
   where q.event_id = p_event_id and q.status = 'open' and q.answer_by > clock_timestamp();

  -- The same change again keeps the request that is waiting.
  if v_at_once or (v_moves and (v_open.id is null
      or (v_cafe, v_start, v_end) is distinct from (v_open.cafe_id, v_open.starts_at, v_open.ends_at))) then
    if clock_timestamp() >= v_event.starts_at - interval '3 hours' then
      perform private.refuse_event('CF016', 'locked', 'time and café are locked in the last 3 hours');
    end if;
    perform private.check_event_time(v_cafe, v_start, v_end);
    update public.event_requests q set status = 'withdrawn'
     where q.event_id = p_event_id and q.status = 'open';
  end if;
  if v_at_once then
    -- private.tell_events tells the people who are going; or the members and followers, when no café had said yes yet.
    update public.events e
       set cafe_id = v_cafe, starts_at = v_start, ends_at = v_end, status = 'confirmed', asked = false,
           moved_at = case v_state when 'confirmed' then clock_timestamp() end
     where e.id = p_event_id
    returning e.* into v_counting;
    if v_state = 'requested' or v_cafe <> v_event.cafe_id then
      perform private.tell_team_posted(v_counting);
    end if;
  elsif v_moves and (v_open.id is null
      or (v_cafe, v_start, v_end) is distinct from (v_open.cafe_id, v_open.starts_at, v_open.ends_at)) then
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, requested_at, answer_by)
    values (p_event_id, case v_state when 'confirmed' then 'change' else 'new' end, v_cafe, v_start, v_end,
            coalesce((select q.note from public.event_requests q
                       where q.event_id = p_event_id order by q.id desc limit 1), ''),
            (select auth.uid()),
            -- On the same clock as events.moved_at, which decides what a request is still about.
            clock_timestamp(),
            -- A change to a confirmed event is answered before its time and café lock.
            case v_state when 'confirmed'
              then least(now() + interval '48 hours', v_event.starts_at - interval '3 hours', v_start)
              else least(now() + interval '48 hours', v_start) end)
    returning * into v_open;
    if v_state = 'requested' then
      update public.events e set cafe_id = v_cafe, starts_at = v_start, ends_at = v_end
       where e.id = p_event_id;
    end if;
  end if;

  update public.events e
     set capacity = coalesce(p_capacity, e.capacity), description = coalesce(v_description, e.description),
         walk_ins = coalesce(p_walk_ins, e.walk_ins)
   where e.id = p_event_id;
  perform private.move_up_waitlist(p_event_id);

  return jsonb_build_object('requested', v_placed and not v_at_once,
    'answer_by', case when v_placed and not v_at_once then v_open.answer_by end,
    'warnings', private.text_warnings(v_event.community_id,
      case when v_moves or v_description is not null
        then v_event.title || ' | ' || coalesce(v_description, v_event.description) else '' end, v_cafe, p_event_id));
end;
$$;

-- As in 20270112100000_words_everywhere.sql, and a café that says yes to a change was asked.
create or replace function private.answer_event_request(
  p_event_id uuid, p_cafe_id uuid, p_staff_id uuid, p_accept boolean, p_reason text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_request public.event_requests;
  v_reason text := case when not p_accept then nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '') end;
begin
  if p_accept is null then
    perform private.refuse_event('22023', 'answer', 'accept is true or false');
  end if;
  perform private.check_event_text(v_reason, 300, 'reason');
  perform private.check_words(v_reason);
  v_event := private.lock_event_run(p_event_id, true);
  v_request := private.last_event_request(p_event_id, p_cafe_id);
  if v_request.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such request at this café');
  end if;

  if v_request.status in ('accepted', 'declined') then
    return jsonb_build_object('already', private.event_request_item(v_request) -> 'answered',
                              'state', private.event_state(v_event));
  end if;
  if v_request.status = 'lapsed'
     or (v_request.status = 'open' and v_request.answer_by <= clock_timestamp()) then
    perform private.refuse_event('CF017', 'lapsed', 'this request was not answered in time');
  end if;
  if v_request.status = 'withdrawn'
     or (v_request.kind = 'new' and v_event.status <> 'requested')
     or (v_request.kind = 'change' and v_event.status <> 'confirmed') then
    perform private.refuse_event('CF011', 'not_open', 'this request was taken back');
  end if;

  if v_request.kind = 'new' then
    with answered as (
      update public.event_requests q
         set status = case when p_accept then 'accepted' else 'declined' end,
             answered_at = clock_timestamp(), answered_by = p_staff_id, reason = v_reason
        from public.events e
       where e.id = q.event_id and e.status = 'requested'
         and (e.id = p_event_id or e.series_id = v_event.series_id)
         and q.cafe_id = p_cafe_id and q.kind = 'new' and q.status = 'open'
         and q.answer_by > clock_timestamp()
      returning q.event_id
    )
    update public.events e
       set status = case when p_accept then 'confirmed'::public.event_status
                         else 'declined'::public.event_status end
      from answered a
     where e.id = a.event_id;
  else
    update public.event_requests q
       set status = case when p_accept then 'accepted' else 'declined' end,
           answered_at = clock_timestamp(), answered_by = p_staff_id, reason = v_reason
     where q.id = v_request.id;
    if p_accept then
      -- Everyone keeps their place at the new time.
      update public.events e
         set cafe_id = v_request.cafe_id, starts_at = v_request.starts_at, ends_at = v_request.ends_at, asked = true
       where e.id = p_event_id;
    end if;
  end if;

  return jsonb_build_object('already', null, 'state',
    (select private.event_state(e) from public.events e where e.id = p_event_id));
end;
$$;

-- As in 20261223140000_community_news_board.sql, and a change that nobody was asked about.
create or replace function private.message_due(p_event public.events, p_now timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case when p_event.status = 'cancelled' then 'cancelled' else 'changed' end
    from (select greatest(p_event.cancelled_at, p_event.moved_at, (
            select max(q.answered_at) from public.event_requests q
             where q.event_id = p_event.id and q.kind = 'change' and q.status = 'accepted')) as at) c
   where p_event.status in ('confirmed', 'cancelled', 'done') and not p_event.withdrawn
     and c.at is not null and p_event.ends_at > p_now
     and not exists (select 1 from public.announcements a
                      where a.event_id = p_event.id and not a.counts and a.created_at >= c.at)
$$;

-- As in 20261230110000_event_reads.sql, with asked and the café.
create or replace function private.organiser_event_item(p_event public.events)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_event.id,
    -- Not even an organiser is told where it is before they are verified, also not by what another
    -- organiser wrote.
    'title', private.shown_title(p_event, case when me.verified then 'full' end),
    'description', case when me.verified or not private.gives_away(p_event.description, p_event.cafe_id)
      then p_event.description else '' end,
    'cafe_id', case when me.verified then p_event.cafe_id end,
    'cafe', case when me.verified then (
      select jsonb_build_object('id', c.id, 'brand_id', c.brand_id, 'name', c.name, 'short_name', coalesce(c.short_name, c.name),
               'area', c.area, 'city', c.city, 'building', c.building, 'paint', c.paint, 'has_card', c.has_card)
        from public.cafes c where c.id = p_event.cafe_id) end,
    'area', private.shown_area(p_event, case when me.verified then 'full' end),
    'starts_at', p_event.starts_at,
    'ends_at', p_event.ends_at,
    'capacity', p_event.capacity,
    'going', public.going_count(p_event),
    'places_left', public.places_left(p_event),
    'audience', p_event.audience,
    'approval', p_event.approval,
    'walk_ins', p_event.walk_ins,
    'perk', public.perk(p_event),
    'repeat', p_event.repeats,
    'series_id', p_event.series_id,
    'state', private.event_state(p_event),
    -- Confirmed and asked: the café accepted it. Confirmed and not asked: it was posted.
    'asked', p_event.asked,
    'pending', (select count(*) from public.event_rsvps r
                 where r.event_id = p_event.id and r.status = 'pending' and p_event.starts_at > now()
                   and private.may_attend(r.user_id, p_event)),
    'waitlist', (select count(*) from public.event_rsvps r
                  where r.event_id = p_event.id and r.status = 'waitlist'),
    'attended', (select count(*) from public.event_attendance a where a.event_id = p_event.id),
    -- Time and café can no longer change.
    'locked', now() >= p_event.starts_at - interval '3 hours',
    'note', case when me.verified then coalesce(latest.note, '') else '' end,
    'answer_by', latest.answer_by,
    -- Why the café said no the last time it was asked, about the event or a change to it.
    'decline_reason', case when latest.status = 'declined' and me.verified then latest.reason end,
    -- A new time or café the café has not answered yet.
    'change', case when latest.kind = 'change' and latest.status = 'open' and latest.answer_by > now()
      then jsonb_build_object('cafe_id', case when me.verified then latest.cafe_id end, 'starts_at', latest.starts_at,
                              'ends_at', latest.ends_at, 'answer_by', latest.answer_by) end,
    'cancel_reason', case when me.verified then p_event.cancel_reason end)
    from (select private.is_verified((select auth.uid())) as verified) me
    left join lateral (
      -- The newest request, unless the event has moved since without one: then it is about nothing any more.
      select q.* from public.event_requests q
       where q.event_id = p_event.id and (p_event.asked or q.kind = 'change')
         and (p_event.moved_at is null or q.requested_at > p_event.moved_at)
       order by q.id desc limit 1
    ) latest on true
$$;

-- As in 20261230140000_event_notices.sql. Nobody is scanned in at a counter, and a café without a card has none.
create or replace function private.tell_events_soon()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(p.user_id, 'event',
    m.name || case a.access when 'full' then ' at ' || c.name else '' end || ', '
      || split_part(private.when_text(e.starts_at), ', ', 2),
    case a.access when 'full' then 'You have a place at ' || e.title || '.' else 'Verify to see where, and to be let in.' end,
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'event_soon:' || e.id,
    p_push_title => m.name || ', ' || split_part(private.when_text(e.starts_at), ', ', 2),
    -- A title that names the café stays off a locked screen.
    p_push_body => case a.access when 'full' then 'You have a place at ' || private.shown_title(e, 'locked') || '.'
      else 'Open the app to read more.' end)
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
