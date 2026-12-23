-- What is done with events: going, asking, the waitlist and walking in, all for verified people only, and
-- the organiser's tools. Every one of them asks private.may_attend after the event is locked.
--
-- New: walk_in, event_text_warnings, private.give_up_places.
-- Replaced, otherwise as they were in their newest versions: rsvp_going, rsvp_cancel,
-- answer_join_request, propose_event and change_event (with new arguments at the end),
-- post_announcement, move_up_waitlist, lock_event_before_start and lock_event_as_organiser.

-- ---------------------------------------------------------------------------
-- A person's place
-- ---------------------------------------------------------------------------

create or replace function private.move_up_waitlist(p_event_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  if not found or v_event.status <> 'confirmed' or clock_timestamp() >= v_event.starts_at then
    return;
  end if;
  update public.event_rsvps r
     set status = 'going', queued_at = null, updated_at = clock_timestamp()
    from (
      select w.user_id from public.event_rsvps w
       where w.event_id = p_event_id and w.status = 'waitlist'
         -- Somebody who may not hold a place any more is passed.
         and private.may_attend(w.user_id, v_event)
       order by w.queued_at, w.user_id
       limit public.places_left(v_event)
    ) n
   where r.event_id = p_event_id and r.user_id = n.user_id;
end;
$$;

create or replace function private.lock_event_before_start(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to answer an event');
  end if;
  -- The person first, as when a verification is taken back: a place is never given while that happens.
  perform 1 from public.users u where u.id = (select auth.uid()) for key share;
  v_event := private.lock_event_run(p_event_id, false);
  if private.event_access((select auth.uid()), v_event) = 'none' then
    perform private.refuse_event('P0002', 'not_found', 'this event is not available to you');
  end if;
  if clock_timestamp() >= v_event.starts_at then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  return v_event;
end;
$$;

-- An event that is not available to the caller does not exist for them.
create or replace function private.lock_event_as_organiser(p_event_id uuid, p_whole_run boolean)
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to run an event');
  end if;
  v_event := private.lock_event_run(p_event_id, p_whole_run);
  if not private.runs_community(v_event.community_id) then
    if private.event_access((select auth.uid()), v_event) = 'none' then
      perform private.refuse_event('P0002', 'not_found', 'no such event');
    end if;
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can do this');
  end if;
  return v_event;
end;
$$;

create or replace function public.rsvp_going(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_status public.rsvp_status;
begin
  v_event := private.lock_event_before_start(p_event_id);
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;
  perform private.require_may_attend(v_user, v_event);

  select r.status into v_status
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_status = 'declined' then
    perform private.refuse_event('CF015', 'declined', 'the organisers could not give you a place');
  end if;

  if v_status is null or v_status = 'cancelled' then
    -- Nobody passes the people already waiting.
    perform private.move_up_waitlist(p_event_id);
    if v_event.approval then
      v_status := 'pending';
    elsif public.places_left(v_event) > 0 then
      v_status := 'going';
    else
      v_status := 'waitlist';
    end if;
    -- The time after the lock, so the order people joined is the order they got their places.
    insert into public.event_rsvps (event_id, user_id, status, updated_at, queued_at)
    values (p_event_id, v_user, v_status, clock_timestamp(),
            case when v_status = 'waitlist' then clock_timestamp() end)
    on conflict (event_id, user_id)
      do update set status = excluded.status, updated_at = excluded.updated_at,
                    queued_at = excluded.queued_at, walk_in_at = null;
  end if;

  return private.rsvp_answer(v_event, v_user);
end;
$$;

-- Before the start as ever. A walk-in place can also be given back while the event is on, until the scan.
create or replace function public.rsvp_cancel(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_mine public.event_rsvps;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to answer an event');
  end if;
  v_event := private.lock_event_run(p_event_id, false);
  select r.* into v_mine from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if private.event_access(v_user, v_event) = 'none'
     and (v_mine.status is null or v_mine.status not in ('going', 'waitlist', 'pending')) then
    perform private.refuse_event('P0002', 'not_found', 'this event is not available to you');
  end if;
  if clock_timestamp() >= v_event.starts_at and (
       v_mine.walk_in_at is null or clock_timestamp() > v_event.ends_at
       or exists (select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user)) then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  if v_mine.status is null or v_mine.status = 'declined' then
    perform private.refuse_event('CF014', 'not_going', 'you are not going to this event');
  end if;

  if v_mine.status <> 'cancelled' then
    update public.event_rsvps r
       set status = 'cancelled', queued_at = null, walk_in_at = null, updated_at = clock_timestamp()
     where r.event_id = p_event_id and r.user_id = v_user;
    perform private.move_up_waitlist(p_event_id);
  end if;

  return private.rsvp_answer(v_event, v_user);
end;
$$;

-- Tap and you are in, from 30 minutes before the start to the end, while there is room. The event is
-- locked, as in rsvp_going and staff_record_visit, so the last place goes to one person.
create function public.walk_in(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_status public.rsvp_status;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to walk in');
  end if;
  perform 1 from public.users u where u.id = v_user for key share;
  v_event := private.lock_event_run(p_event_id, false);
  if private.event_access(v_user, v_event) = 'none' then
    perform private.refuse_event('P0002', 'not_found', 'this event is not available to you');
  end if;
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;
  perform private.require_may_attend(v_user, v_event);

  select r.status into v_status from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_status = 'declined' then
    perform private.refuse_event('CF015', 'declined', 'the organisers could not give you a place');
  end if;
  if v_status is distinct from 'going' then
    if not v_event.walk_ins then
      perform private.refuse_event('CF170', 'no_walk_ins', 'this event takes no walk-ins');
    end if;
    if clock_timestamp() < private.event_opens_at(v_event) or clock_timestamp() > v_event.ends_at then
      perform private.refuse_event('CF171', 'not_on', 'walk-ins open 30 minutes before the start');
    end if;
    -- Nobody passes the people already waiting. It may be this person's turn.
    perform private.move_up_waitlist(p_event_id);
    select r.status into v_status from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  end if;

  if v_status is distinct from 'going' then
    if public.places_left(v_event) = 0 and not exists (
      select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user) then
      perform private.refuse_event('CF013', 'full', 'this event is full');
    end if;
    insert into public.event_rsvps (event_id, user_id, status, updated_at, walk_in_at)
    values (p_event_id, v_user, 'going', clock_timestamp(), clock_timestamp())
    on conflict (event_id, user_id)
      do update set status = excluded.status, updated_at = excluded.updated_at, queued_at = null,
                    walk_in_at = excluded.walk_in_at;
    -- The organisers hear it even from somebody they blocked, without saying who.
    perform private.tell(r.user_id, 'walk_in',
      case when private.kept_apart(r.user_id, v_user) then 'Someone' else private.first_name(v_user) end || ' is walking in',
      private.shown_title(v_event, private.event_access(r.user_id, v_event)) || '.',
      jsonb_build_object('screen', 'event', 'eventId', v_event.id,
        'picture', private.profile_picture(r.user_id, v_user)),
      'walk_in:' || v_event.id || ':' || md5(v_event.id::text || v_user::text))
      from public.community_roles r
     where r.community_id = v_event.community_id and r.user_id <> v_user;
  end if;

  return private.rsvp_answer(v_event, v_user) || jsonb_build_object('walk_in', exists (
    select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user and r.walk_in_at is not null));
end;
$$;

-- Somebody who may not come any more: every place, spot and request at events that are not over, or only
-- those at events for women. Who was scanned in stays in. The caller holds the person's row.
create function private.give_up_places(p_user uuid, p_women_only boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  r record;
begin
  for r in
    select e.id from public.events e
     where e.ends_at > now() and (not p_women_only or e.audience = 'women')
       and exists (select 1 from public.event_rsvps x where x.event_id = e.id and x.user_id = p_user
                      and x.status in ('going', 'waitlist', 'pending'))
       and not exists (select 1 from public.event_attendance a where a.event_id = e.id and a.user_id = p_user)
     order by e.id for update of e
  loop
    update public.event_rsvps x
       set status = 'cancelled', queued_at = null, walk_in_at = null, updated_at = clock_timestamp()
     where x.event_id = r.id and x.user_id = p_user and x.status in ('going', 'waitlist', 'pending');
    perform private.move_up_waitlist(r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- The organiser's tools
-- ---------------------------------------------------------------------------

create or replace function public.answer_join_request(p_event_id uuid, p_user_id uuid, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_was public.rsvp_status;
  v_now public.rsvp_status;
begin
  perform 1 from public.users u where u.id = p_user_id for key share;
  v_event := private.lock_event_as_organiser(p_event_id, false);
  if p_answer = 'approve' then v_now := 'going';
  elsif p_answer = 'waitlist' then v_now := 'waitlist';
  elsif p_answer = 'decline' then v_now := 'declined';
  else perform private.refuse_event('22023', 'answer', 'answer is approve, waitlist or decline');
  end if;
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;
  if clock_timestamp() >= v_event.starts_at then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;

  select r.status into v_was
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = p_user_id;
  -- Already answered this way, and perhaps moved up since.
  if v_was = v_now or (v_now = 'waitlist' and v_was = 'going') then
    return private.rsvp_answer(v_event, p_user_id);
  end if;
  -- A no can always be said; a place only goes to somebody who may come.
  if v_was is distinct from 'pending' or (v_now <> 'declined' and not private.may_attend(p_user_id, v_event)) then
    perform private.refuse_event('CF018', 'no_request', 'this person is not asking to join');
  end if;

  perform private.move_up_waitlist(p_event_id);
  if v_now = 'going' and public.places_left(v_event) = 0 then
    perform private.refuse_event('CF013', 'full', 'this event is full');
  end if;
  update public.event_rsvps r
     set status = v_now, updated_at = clock_timestamp(),
         queued_at = case when v_now = 'waitlist' then clock_timestamp() end
   where r.event_id = p_event_id and r.user_id = p_user_id;
  perform private.move_up_waitlist(p_event_id);
  return private.rsvp_answer(v_event, p_user_id);
end;
$$;

-- Whether a text says where an event is: of the café being asked, of one event, or of every event of the
-- community to come. An organiser who is not verified gets an empty list: the answer would tell them.
create function private.text_warnings(p_community_id uuid, p_text text, p_cafe_id uuid, p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(distinct w.word), '[]'::jsonb)
    from (
      select p_cafe_id as cafe_id where p_cafe_id is not null
      union
      select e.cafe_id from public.events e
       where e.community_id = p_community_id
         and case when p_event_id is not null then e.id = p_event_id
                  else p_cafe_id is null and e.status in ('requested', 'confirmed') and e.ends_at > now() end
    ) k
    cross join lateral unnest(private.names_place(p_text, k.cafe_id)) w(word)
   where private.is_verified((select auth.uid()))
$$;

-- The same before it is sent, so that the app can ask first. Nothing is blocked.
create function public.event_text_warnings(
  p_community_id uuid, p_text text, p_cafe_id uuid default null, p_event_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.community_as_organiser(p_community_id, false);
  perform private.require_verified((select auth.uid()));
  return private.text_warnings(p_community_id, p_text, p_cafe_id, p_event_id);
end;
$$;

drop function public.propose_event(uuid, uuid, text, timestamptz, timestamptz, integer, text, text, text, text);
create function public.propose_event(
  p_community_id uuid,
  p_cafe_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer,
  p_description text default '',
  p_audience text default 'open',
  p_repeat text default 'none',
  p_note text default '',
  p_approval boolean default null,
  p_walk_ins boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''), E' \t\r\n');
  v_description text := btrim(coalesce(p_description, ''), E' \t\r\n');
  v_note text := btrim(coalesce(p_note, ''), E' \t\r\n');
  -- An app from before 23 Dec 2026 knows two kinds the organiser approves, women and adults.
  v_audience text := case p_audience when 'adults' then 'open' else p_audience end;
  v_approval boolean := coalesce(p_approval, p_audience <> 'open');
  v_warnings jsonb;
  v_event public.events;
  v_series uuid;
  v_answer_by timestamptz;
  v_start timestamptz;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to propose an event');
  end if;
  -- One proposal at a time per community, so a second tap finds the first.
  perform 1 from public.communities c where c.id = p_community_id for no key update;
  if not private.runs_community(p_community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can propose events');
  end if;
  perform private.require_verified(v_user);
  if v_title = '' then
    perform private.refuse_event('22023', 'no_title', 'an event has a title');
  end if;
  perform private.check_event_text(v_title, 60, 'title');
  perform private.check_event_text(v_description, 400, 'description');
  perform private.check_event_text(v_note, 300, 'note');
  if p_capacity is null or p_capacity not between 4 and 60 then
    perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
  end if;
  if p_audience is null or p_audience not in ('open', 'women', 'adults') then
    perform private.refuse_event('22023', 'audience', 'audience is open or women');
  end if;
  if p_repeat is null or p_repeat not in ('none', 'weekly', 'monthly') then
    perform private.refuse_event('22023', 'repeat', 'repeat is none, weekly or monthly');
  end if;

  v_warnings := to_jsonb(private.names_place(v_title || ' | ' || v_description, p_cafe_id));

  select e.* into v_event from public.events e
   where e.community_id = p_community_id and e.cafe_id = p_cafe_id and e.title = v_title
     and e.starts_at = p_starts_at and e.ends_at = p_ends_at
     and private.event_state(e) in ('requested', 'confirmed')
   order by e.created_at, e.id
   limit 1;
  if found then
    return (
      select jsonb_build_object(
               'event_ids', jsonb_agg(e.id order by e.starts_at, e.id),
               'answer_by', (select q.answer_by from public.event_requests q
                              where q.event_id = v_event.id order by q.id desc limit 1),
               'warnings', v_warnings)
        from public.events e
       where e.id = v_event.id or e.series_id = v_event.series_id);
  end if;

  perform private.check_event_time(p_cafe_id, p_starts_at, p_ends_at);

  v_answer_by := least(now() + interval '48 hours', p_starts_at);
  if p_repeat <> 'none' then
    v_series := gen_random_uuid();
  end if;
  for i in 0 .. case p_repeat when 'weekly' then 3 when 'monthly' then 2 else 0 end loop
    v_start := (p_starts_at at time zone c_tz
      + i * case p_repeat when 'monthly' then interval '1 month' else interval '7 days' end) at time zone c_tz;
    insert into public.events (community_id, cafe_id, title, description, starts_at, ends_at, capacity,
                               status, audience, approval, walk_ins, repeats, series_id)
    values (p_community_id, p_cafe_id, v_title, v_description, v_start, v_start + (p_ends_at - p_starts_at),
            p_capacity, 'requested', v_audience, v_approval, coalesce(p_walk_ins, false), p_repeat, v_series)
    returning id into v_id;
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
    values (v_id, 'new', p_cafe_id, v_start, v_start + (p_ends_at - p_starts_at), v_note, v_user, v_answer_by);
    v_ids := v_ids || v_id;
  end loop;

  return jsonb_build_object('event_ids', to_jsonb(v_ids), 'answer_by', v_answer_by, 'warnings', v_warnings);
end;
$$;

drop function public.change_event(uuid, integer, text, uuid, timestamptz, timestamptz);
create function public.change_event(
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
  v_requested boolean;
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

  v_cafe := coalesce(p_cafe_id, v_event.cafe_id);
  v_start := coalesce(p_starts_at, v_event.starts_at);
  v_end := coalesce(p_ends_at, v_event.ends_at);
  v_moves := (v_cafe, v_start, v_end) is distinct from (v_event.cafe_id, v_event.starts_at, v_event.ends_at);
  v_requested := v_moves or (v_state = 'requested'
    and (p_cafe_id is not null or p_starts_at is not null or p_ends_at is not null));

  select q.* into v_open from public.event_requests q
   where q.event_id = p_event_id and q.status = 'open' and q.answer_by > clock_timestamp();

  -- The same change again keeps the request that is waiting.
  if v_moves and (v_open.id is null
      or (v_cafe, v_start, v_end) is distinct from (v_open.cafe_id, v_open.starts_at, v_open.ends_at)) then
    if clock_timestamp() >= v_event.starts_at - interval '3 hours' then
      perform private.refuse_event('CF016', 'locked', 'time and café are locked in the last 3 hours');
    end if;
    perform private.check_event_time(v_cafe, v_start, v_end);
    update public.event_requests q set status = 'withdrawn'
     where q.event_id = p_event_id and q.status = 'open';
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
    values (p_event_id, case v_state when 'confirmed' then 'change' else 'new' end, v_cafe, v_start, v_end,
            coalesce((select q.note from public.event_requests q
                       where q.event_id = p_event_id order by q.id desc limit 1), ''),
            (select auth.uid()),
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

  return jsonb_build_object('requested', v_requested,
    'answer_by', case when v_requested then v_open.answer_by end,
    'warnings', private.text_warnings(v_event.community_id,
      case when v_moves or v_description is not null
        then v_event.title || ' | ' || coalesce(v_description, v_event.description) else '' end, v_cafe, p_event_id));
end;
$$;

create or replace function public.post_announcement(p_community_id uuid, p_text text, p_event_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, true);
  v_user constant uuid := (select auth.uid());
  -- After the lock.
  v_now constant timestamptz := clock_timestamp();
  v_text constant text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_event public.events;
  v_free boolean := false;
  v_id uuid;
begin
  if char_length(v_text) not between 1 and 300 then
    perform private.refuse_event('22023', 'length', 'an announcement has 1 to 300 characters');
  end if;

  if p_event_id is not null then
    select e.* into v_event from public.events e
     where e.id = p_event_id and e.community_id = p_community_id
       and e.status in ('confirmed', 'cancelled', 'done') and not e.withdrawn;
    if not found then
      perform private.refuse_event('22023', 'event', 'this is not an event on the community''s page');
    end if;
    v_free := private.message_due(v_event, v_now) is not null;
  end if;

  select a.id into v_id from public.announcements a
   where a.community_id = p_community_id and a.author_id = v_user and a.text = v_text
     and a.event_id is not distinct from p_event_id and a.deleted_at is null
     and a.created_at >= date_trunc('day', v_now at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
   order by a.created_at limit 1;
  if v_id is null then
    if not v_free and private.next_announcement_at(p_community_id) is not null then
      perform private.refuse_event('CF040', 'one_a_day', 'this community has posted its announcement today');
    end if;
    insert into public.announcements (community_id, author_id, text, event_id, counts, created_at)
    values (p_community_id, v_user, v_text, p_event_id, not v_free, v_now)
    returning id into v_id;
  end if;

  return jsonb_build_object('id', v_id, 'members', public.member_count(v_community), 'followers', 0,
    'warnings', private.text_warnings(p_community_id, v_text, null, p_event_id));
end;
$$;

revoke all on function
  private.give_up_places(uuid, boolean), private.text_warnings(uuid, text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function
  public.walk_in(uuid), public.event_text_warnings(uuid, text, uuid, uuid),
  public.propose_event(uuid, uuid, text, timestamptz, timestamptz, integer, text, text, text, text, boolean, boolean),
  public.change_event(uuid, integer, text, uuid, timestamptz, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function
  public.walk_in(uuid), public.event_text_warnings(uuid, text, uuid, uuid),
  public.propose_event(uuid, uuid, text, timestamptz, timestamptz, integer, text, text, text, text, boolean, boolean),
  public.change_event(uuid, integer, text, uuid, timestamptz, timestamptz, boolean)
  to authenticated, service_role;
