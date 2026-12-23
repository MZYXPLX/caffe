-- What is read about events. Every function here asks private.event_access, or private.is_verified where
-- somebody who is not verified gets no event at all: the map, a café's page and search.
--
-- New: community_events, event_page, my_events, event_check_in, owner_event_run.
-- Replaced, otherwise as they were in their newest versions: explore_cafes, event_button,
-- event_shown_going, my_rsvps, community_announcements, community_board, organiser_event_item,
-- event_request_item, event_join_requests, community_totals, freeze_community_board, owner_event_perk and
-- owner_set_event_perk.

-- ---------------------------------------------------------------------------
-- The parts of an answer
-- ---------------------------------------------------------------------------

-- From 30 minutes before the start to the end. Whether there is room is another question.
create function private.walk_in_open(p_event public.events)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_event.walk_ins and p_event.status = 'confirmed'
     and now() between private.event_opens_at(p_event) and p_event.ends_at
$$;

-- Where a person stands with an event.
create function private.my_place(p_event public.events, p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select jsonb_build_object('status',
             case r.status when 'cancelled' then 'none'
                           when 'pending' then case when p_event.starts_at <= now() then 'closed' else 'pending' end
                           else r.status::text end)
           || case when r.status = 'waitlist'
                then jsonb_build_object('position', private.waitlist_position(r.event_id, r.user_id)) else '{}'::jsonb end
           || case when r.status = 'going'
                then jsonb_build_object('walk_in', r.walk_in_at is not null) else '{}'::jsonb end
      from public.event_rsvps r where r.event_id = p_event.id and r.user_id = p_user
  ), '{"status": "none"}'::jsonb)
$$;

-- The locked shape is built apart, so nothing that is added to the full one gets into it.
create function private.event_item(p_event public.events, p_user uuid, p_access text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', p_event.id,
           'title', private.shown_title(p_event, p_access),
           'verify', p_access is distinct from 'full',
           'status', private.event_state(p_event),
           'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind, 'mark', m.mark),
           'day', private.lahore_date(p_event.starts_at),
           'area', private.shown_area(p_event, p_access),
           'mine', private.my_place(p_event, p_user))
         || case when p_access = 'full' then jsonb_build_object(
           'starts_at', p_event.starts_at,
           'ends_at', p_event.ends_at,
           'cafe', jsonb_build_object('id', c.id, 'brand_id', c.brand_id, 'name', c.name,
             'short_name', coalesce(c.short_name, c.name), 'area', c.area, 'city', c.city,
             'building', c.building, 'paint', c.paint),
           'going', public.going_count(p_event),
           'capacity', p_event.capacity,
           'places_left', public.places_left(p_event),
           'audience', p_event.audience,
           'approval', p_event.approval,
           'perk', public.perk(p_event),
           'walk_ins', p_event.walk_ins,
           'walk_in_open', private.walk_in_open(p_event)) else '{}'::jsonb end
    from public.communities m
    join public.cafes c on c.id = p_event.cafe_id
   where m.id = p_event.community_id
$$;

create function private.event_button_kind(p_event public.events, p_user uuid, p_access text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_state public.event_status := private.event_state(p_event);
  v_mine jsonb := private.my_place(p_event, p_user);
  v_started boolean := p_event.starts_at <= now();
  v_left integer := public.places_left(p_event);
begin
  if v_state = 'cancelled' then
    return '{"kind": "cancelled"}';
  elsif v_state <> 'confirmed' then
    return null;
  elsif p_access is distinct from 'full' or not private.is_verified(p_user) then
    return '{"kind": "verify"}';
  elsif not private.may_attend(p_user, p_event)
     or exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user) then
    -- A man who organises an event for women, or somebody who is in already.
    return null;
  elsif (v_mine ->> 'walk_in')::boolean then
    return '{"kind": "walkedIn"}';
  elsif v_mine ->> 'status' = 'going' then
    return case when not v_started then '{"kind": "youAreGoing"}'::jsonb end;
  elsif private.walk_in_open(p_event) and v_left > 0 and v_mine ->> 'status' <> 'declined' then
    return jsonb_build_object('kind', 'walkIn', 'places_left', v_left);
  elsif v_started then
    return null;
  end if;
  return case
    when v_mine ->> 'status' = 'waitlist' then
      jsonb_build_object('kind', 'onWaitlist', 'position', (v_mine ->> 'position')::integer)
    when v_mine ->> 'status' = 'pending' then jsonb_build_object('kind', 'requestSent')
    when p_event.approval then jsonb_build_object('kind', 'request')
    when v_left > 0 then jsonb_build_object('kind', 'going', 'places_left', v_left)
    else jsonb_build_object('kind', 'joinWaitlist') end;
end;
$$;

create function private.event_cancelled(p_event public.events)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when p_event.status = 'cancelled' and p_event.cancelled_at is not null then
    jsonb_build_object(
      'by', (select r.display_name from public.community_roles r
              where r.community_id = p_event.community_id and r.user_id = p_event.cancelled_by),
      'at', p_event.cancelled_at,
      'reason', p_event.cancel_reason) end
$$;

-- ---------------------------------------------------------------------------
-- Lists and one event
-- ---------------------------------------------------------------------------

-- Confirmed events that are not over, the soonest first: of one community, or of all.
create function public.community_events(p_community_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.event_item(e, me.id, a.access) order by e.starts_at, e.id), '[]'::jsonb)
    from (select (select auth.uid()) as id) me
    cross join public.events e
    cross join lateral (select private.event_access(me.id, e) as access) a
   where e.status = 'confirmed' and e.ends_at > now()
     and (p_community_id is null or e.community_id = p_community_id)
     and a.access <> 'none'
$$;

-- Everything the event's screen shows, in one answer. Null: not available, for whatever reason. The app
-- says the same for all of them.
create function public.event_page(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_access text;
  v_page jsonb;
begin
  select e.* into v_event from public.events e
   where e.id = p_event_id and e.status in ('confirmed', 'cancelled', 'done');
  v_access := private.event_access(v_user, v_event);
  if v_event.id is null or v_access = 'none' then
    return null;
  end if;
  v_page := private.event_item(v_event, v_user, v_access)
    || jsonb_build_object('button', private.event_button_kind(v_event, v_user, v_access));
  if v_access <> 'full' then
    return v_page;
  end if;
  return v_page || jsonb_build_object(
    'description', v_event.description,
    'cancelled', private.event_cancelled(v_event),
    'cafe', (select (v_page -> 'cafe') || jsonb_build_object('address', c.address,
                      'lat', extensions.st_y(c.location::extensions.geometry),
                      'lon', extensions.st_x(c.location::extensions.geometry),
                      'punches', (select k.punches from public.cards k where k.brand_id = c.brand_id and k.user_id = v_user))
               from public.cafes c where c.id = v_event.cafe_id),
    'organisers', (select coalesce(jsonb_agg(jsonb_build_object('name', r.display_name, 'role', r.role)
                             order by r.created_at, r.user_id), '[]'::jsonb)
                     from public.community_roles r where r.community_id = v_event.community_id),
    'organiser', exists (select 1 from public.community_roles r
                          where r.community_id = v_event.community_id and r.user_id = v_user),
    'shown', (select coalesce(jsonb_agg(jsonb_build_object('user_id', g.user_id, 'name', g.name)), '[]'::jsonb)
                from public.event_shown_going(p_event_id) g),
    'show_name', (select jsonb_build_object('show', u.show_name, 'asked', u.show_name_asked)
                    from public.users u where u.id = v_user));
end;
$$;

-- What the person has a place at, waits for or asked to join.
create function public.my_events()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return coalesce((
    select jsonb_agg(private.event_item(e, v_user, a.access) order by e.starts_at, e.id)
      from public.event_rsvps r
      join public.events e on e.id = r.event_id
      cross join lateral (select private.event_access(v_user, e) as access) a
     where r.user_id = v_user and r.status in ('going', 'waitlist', 'pending')
       and e.status = 'confirmed' and e.ends_at > now()
       and a.access <> 'none'
  ), '[]'::jsonb);
end;
$$;

-- What the barista's scan at an event gave. The person was there, so it says everything.
create function public.event_check_in(p_visit_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return (
    select jsonb_build_object(
             'event', private.event_item(e, v_user, 'full'),
             'xp', (select coalesce(sum(x.delta), 0) from public.xp_ledger x where x.visit_id = v.id and x.source = 'event'),
             'organiser', exists (select 1 from public.community_roles r
                                   where r.community_id = e.community_id and r.user_id = v_user),
             'walk_in', not exists (select 1 from public.event_rsvps r where r.event_id = e.id and r.user_id = v_user
                                       and r.status = 'going' and r.walk_in_at is null),
             'bonus_punches', (select coalesce(sum(p.delta), 0) from public.punch_ledger p
                                where p.visit_id = v.id and p.reason = 'event_perk'))
      from public.event_attendance a
      join public.visits v on v.id = a.visit_id
      join public.events e on e.id = a.event_id
     where a.visit_id = p_visit_id and a.user_id = v_user);
end;
$$;

-- The accepted events of the run an event belongs to, itself first, for an owner of its café.
create function public.owner_event_run(p_event_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_agg(o.id order by o.id <> e.id, o.starts_at, o.id)
    from public.events e
    join public.events o on o.id = e.id or (o.series_id = e.series_id and o.status = 'confirmed')
   where e.id = p_event_id and public.is_owner_at(e.cafe_id) and public.is_owner_at(o.cafe_id)
$$;

-- What the café gives people who come. No event and an event at another café get the same refusal, so
-- nobody can tell that an event exists.
-- none or double_punch.
create or replace function public.owner_event_perk(p_event_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cafe uuid;
begin
  perform private.require_signed_in();
  select e.cafe_id into v_cafe from public.events e where e.id = p_event_id;
  perform private.cafe_owner_staff_id(v_cafe);
  return coalesce((select p.perk from private.event_perks p
                    where p.event_id = p_event_id and p.cafe_id = v_cafe), 'none');
end;
$$;

-- Sets the perk until the event starts, and returns it.
create or replace function public.owner_set_event_perk(p_event_id uuid, p_perk text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  perform private.require_signed_in();
  select * into v_event from public.events e where e.id = p_event_id for share;
  perform private.cafe_owner_staff_id(v_event.cafe_id);
  if p_perk is null or p_perk not in ('none', 'double_punch') then
    raise exception 'no such perk' using errcode = '22023';
  end if;
  if v_event.status not in ('requested', 'confirmed') or v_event.starts_at <= now() then
    raise exception 'the perk can no longer change' using errcode = 'CF033';
  end if;

  insert into private.event_perks (event_id, cafe_id, perk, set_by)
  values (p_event_id, v_event.cafe_id, p_perk, (select auth.uid()))
  on conflict (event_id) do update
    set cafe_id = excluded.cafe_id, perk = excluded.perk, set_by = excluded.set_by,
        set_at = excluded.set_at;
  return p_perk;
end;
$$;

create or replace function public.event_button(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_access text;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to see events');
  end if;
  select e.* into v_event from public.events e
   where e.id = p_event_id and e.status in ('confirmed', 'cancelled', 'done');
  v_access := private.event_access(v_user, v_event);
  if v_event.id is null or v_access = 'none' then
    return null;
  end if;
  return jsonb_build_object(
      'verify', v_access <> 'full',
      'status', private.event_state(v_event),
      'mine', private.my_place(v_event, v_user),
      'button', private.event_button_kind(v_event, v_user, v_access))
    || case when v_access = 'full' then jsonb_build_object(
      'audience', v_event.audience,
      'approval', v_event.approval,
      'going', public.going_count(v_event),
      'capacity', v_event.capacity,
      'places_left', public.places_left(v_event),
      'walk_ins', v_event.walk_ins,
      'walk_in_open', private.walk_in_open(v_event),
      'cancelled', private.event_cancelled(v_event)) else '{}'::jsonb end;
end;
$$;

-- Names only for somebody whom others may meet there.
create or replace function public.event_shown_going(p_event_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, private.customer_name(u.id)
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
    join public.users u on u.id = r.user_id
   where r.event_id = p_event_id
     and r.status = 'going'
     and e.status in ('confirmed', 'cancelled', 'done')
     and u.show_name
     and not private.blocked_between((select auth.uid()), u.id)
     and private.is_verified((select auth.uid()))
     and private.event_access((select auth.uid()), e) = 'full'
   order by r.updated_at, u.id
$$;

create or replace function public.my_rsvps()
returns table (event_id uuid, status text, queue_position integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id,
         case when r.status = 'pending' and e.starts_at <= now() then 'closed' else r.status::text end,
         private.waitlist_position(r.event_id, r.user_id)
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
   where r.user_id = (select auth.uid())
     and r.status <> 'cancelled'
     and e.ends_at > now()
     and private.event_access(r.user_id, e) <> 'none'
   order by e.starts_at, e.id
$$;

-- ---------------------------------------------------------------------------
-- The map, a café's page and search (cafe_page and search_cafes read explore_cafes)
-- ---------------------------------------------------------------------------

create or replace function public.explore_cafes(p_city text default 'Lahore', p_area text default null)
returns table (
  id uuid,
  name text,
  short_name text,
  brand_id uuid,
  brand_name text,
  area text,
  city text,
  lat double precision,
  lon double precision,
  building public.cafe_building,
  paint public.cafe_paint,
  -- As in cafes.hours: Lahore time, a close at or before the open is after midnight.
  hours jsonb,
  -- Of the caller's card once it has a punch; otherwise of a new card.
  slots smallint,
  -- On the caller's card for the brand; null when they hold none.
  punches integer,
  -- The caller has a reward they can use here (any café of the brand, D48).
  reward_ready boolean,
  check_ins_last_hour integer,
  -- Its place in its area by check-ins this month, 1 first; null with none this month.
  popular_place integer,
  cafes_in_area integer,
  -- In the top 3 of an area with 10 or more partner cafés.
  is_popular boolean,
  -- Whole days since it became a partner café.
  days_since_joined integer,
  -- In its first 30 days.
  is_new boolean,
  -- C3 fills these four. A café without a rank shows "New".
  rating numeric,
  reviews integer,
  rank_in_area integer,
  rank_in_city integer,
  -- Only for a verified person, and a women-only event only for whom it is available. Confirmed, not
  -- over yet, starting within 7 days, today included, soonest first: id, title, starts_at, ends_at,
  -- day (0 today), going, capacity, places_left, audience, approval, walk_ins, walk_in_open, mine,
  -- community {id, name, kind, mark}.
  events jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with moment as (
    select m.today, m.today at time zone 'Asia/Karachi' as day_starts,
           date_trunc('month', m.today)::date as month,
           private.is_verified((select auth.uid())) as verified
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
  ), counted as (
    select c.*, n.last_hour, k.this_month,
           count(*) over (partition by c.area)::integer as in_area,
           row_number() over (partition by c.area order by k.this_month desc, c.id)::integer as place
      from public.cafes c
      cross join moment m
      cross join lateral (
        select count(*)::integer as last_hour
          from public.visits v
         where v.cafe_id = c.id and v.created_at > now() - interval '1 hour' and v.undone_at is null
      ) n
      cross join lateral (
        select coalesce(sum(x.check_ins), 0)::integer as this_month
          from private.cafe_month_check_ins x
         where x.cafe_id = c.id and x.month >= m.month
      ) k
     where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
  )
  select c.id, c.name, coalesce(c.short_name, c.name), b.id, b.name, c.area, c.city,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry),
         c.building, c.paint, c.hours, coalesce(k.slots, b.card_slots),
         k.punches,
         exists (
           select 1 from public.rewards r
            where r.user_id = (select auth.uid()) and r.brand_id = b.id
              and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
         ),
         c.last_hour,
         case when c.this_month > 0 then c.place end,
         c.in_area,
         c.this_month > 0 and c.place <= 3 and c.in_area >= 10,
         greatest(floor(extract(epoch from now() - c.live_at) / 86400), 0)::integer,
         c.live_at > now() - interval '30 days',
         null::numeric, 0, null::integer, null::integer,
         coalesce(e.events, '[]'::jsonb)
    from counted c
    cross join moment m
    join public.brands b on b.id = c.brand_id
    left join public.cards k on k.brand_id = b.id and k.user_id = (select auth.uid())
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', ev.id,
               'title', ev.title,
               'starts_at', ev.starts_at,
               'ends_at', ev.ends_at,
               -- One that began last night and is still on belongs to today.
               'day', greatest((ev.starts_at at time zone 'Asia/Karachi')::date - m.today::date, 0),
               'going', public.going_count(ev),
               'capacity', ev.capacity,
               'places_left', public.places_left(ev),
               'audience', ev.audience,
               'approval', ev.approval,
               'walk_ins', ev.walk_ins,
               'walk_in_open', private.walk_in_open(ev),
               'mine', private.my_place(ev, (select auth.uid())),
               'community', jsonb_build_object(
                 'id', co.id, 'name', co.name, 'kind', co.kind, 'mark', co.mark)
             ) order by ev.starts_at, ev.id) as events
        from public.events ev
        join public.communities co on co.id = ev.community_id
       where m.verified
         and ev.cafe_id = c.id
         and ev.status = 'confirmed'
         and ev.ends_at > now()
         and ev.starts_at < m.day_starts + interval '7 days'
         and private.event_access((select auth.uid()), ev) = 'full'
    ) e on true
   order by c.name, c.id
$$;

-- ---------------------------------------------------------------------------
-- The organiser's and the host café's own lists
-- ---------------------------------------------------------------------------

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
      select q.* from public.event_requests q where q.event_id = p_event.id order by q.id desc limit 1
    ) latest on true
$$;

create or replace function private.event_request_item(p_request public.event_requests)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'event_id', e.id,
    'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind,
      'past_events', (select count(*) from public.events o
                       where o.community_id = m.id and o.status in ('confirmed', 'done') and o.ends_at <= now()
                         -- The counter phone is nobody in particular.
                         and (o.audience <> 'women' or e.audience = 'women'))),
    'organiser', (select r.display_name from public.community_roles r
                   where r.community_id = m.id
                   order by (r.user_id = p_request.requested_by) desc nulls last, r.created_at, r.user_id
                   limit 1),
    'title', e.title,
    'starts_at', p_request.starts_at,
    'ends_at', p_request.ends_at,
    'capacity', e.capacity,
    'audience', e.audience,
    'approval', e.approval,
    'walk_ins', e.walk_ins,
    'repeat', e.repeats,
    'note', p_request.note,
    'answer_by', p_request.answer_by,
    'is_change', p_request.kind = 'change',
    'open', p_request.status = 'open' and p_request.answer_by > now(),
    'answered', case when p_request.status in ('accepted', 'declined') then jsonb_build_object(
      'by', (select s.display_name from public.cafe_staff s where s.id = p_request.answered_by),
      'at', p_request.answered_at,
      'accepted', p_request.status = 'accepted') end)
    from public.events e
    join public.communities m on m.id = e.community_id
   where e.id = p_request.event_id
$$;

create or replace function public.event_join_requests(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  if not found or not private.runs_community(v_event.community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this event''s organisers can read this');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'user_id', r.user_id,
             'name', private.customer_name(r.user_id),
             'came_to', (select count(*) from public.event_attendance a
                           join public.events o on o.id = a.event_id
                          where a.user_id = r.user_id and o.community_id = v_event.community_id)
           ) order by r.updated_at, r.user_id)
      from public.event_rsvps r
     where r.event_id = p_event_id and r.status = 'pending'
       and v_event.status = 'confirmed' and v_event.starts_at > now()
       -- One of somebody who is not verified yet appears once they are.
       and private.may_attend(r.user_id, v_event)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------------

-- One about an event that is not available to this person is not there for them.
create function private.announcement_there(p_user uuid, p_announcement public.announcements)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_announcement.event_id is null or exists (
    select 1 from public.events e
     where e.id = p_announcement.event_id and private.event_access(p_user, e) <> 'none')
$$;

-- Whether its text would tell somebody who is not verified where an event of the community is.
create function private.announcement_hidden(p_user uuid, p_announcement public.announcements)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not private.is_verified(p_user) and exists (
    select 1 from (select distinct e.cafe_id from public.events e where e.community_id = p_announcement.community_id) k
     where private.gives_away(p_announcement.text, k.cafe_id))
$$;

create or replace function public.community_announcements(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to read a community''s page');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id,
             'author', case when r.user_id is null then 'An organiser'
                         else coalesce(r.display_name, private.customer_name(a.author_id)) end,
             'role', coalesce(r.role, 'organiser'),
             'at', a.created_at,
             'text', case when not a.hidden then a.text end,
             'verify', a.hidden,
             'event_id', a.event_id
           ) order by a.created_at desc, a.id)
      from (select x.*, private.announcement_hidden(v_user, x) as hidden from public.announcements x
             where x.community_id = p_community_id and x.deleted_at is null
               and private.announcement_there(v_user, x)
             order by x.created_at desc, x.id limit 30) a
      join public.communities c on c.id = a.community_id and c.hidden_at is null
      left join public.community_roles r on r.community_id = a.community_id and r.user_id = a.author_id
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- The community board. Events for women only are counted for verified women only, so there are two boards.
-- A closed season keeps both. open_attended is null in a season that closed before this: then there is one.
-- ---------------------------------------------------------------------------
alter table public.community_season_results
  add column open_rank integer check (open_rank > 0),
  add column open_attended integer check (open_attended >= 0),
  add column open_events integer,
  add column open_cafe_ids uuid[];

drop function private.community_totals(text, timestamptz, timestamptz);
create function private.community_totals(p_city text, p_from timestamptz, p_to timestamptz, p_women boolean default true)
returns table (community_id uuid, rank integer, attended integer, events integer, cafe_ids uuid[])
language sql
stable
set search_path = ''
as $$
  select e.community_id,
         (row_number() over (order by count(*) desc, max(a.created_at), e.community_id))::integer,
         count(*)::integer,
         count(distinct a.event_id)::integer,
         array_agg(distinct v.cafe_id)
    from public.event_attendance a
    join public.events e on e.id = a.event_id
    join public.visits v on v.id = a.visit_id
    join public.cafes c on c.id = v.cafe_id
   where a.created_at >= p_from and a.created_at < p_to and c.city = p_city
     and (p_women or e.audience <> 'women')
   group by e.community_id
$$;

create or replace function private.freeze_community_board(p_season_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.community_season_results (season_id, community_id, rank, attended, events, cafe_ids,
                                               open_rank, open_attended, open_events, open_cafe_ids)
  select s.id, t.community_id, t.rank, t.attended, t.events, t.cafe_ids,
         o.rank, coalesce(o.attended, 0), o.events, o.cafe_ids
    from public.seasons s
    cross join lateral private.community_totals(s.city, s.starts_at, s.ends_at) t
    left join lateral private.community_totals(s.city, s.starts_at, s.ends_at, false) o on o.community_id = t.community_id
   where s.id = p_season_id
$$;

-- Seasons that closed with events for women in them.
update public.community_season_results r
   set open_rank = o.rank, open_attended = coalesce(o.attended, 0), open_events = o.events, open_cafe_ids = o.cafe_ids
  from public.seasons s, public.community_season_results k
  left join lateral (
    select t.* from public.seasons z
     cross join lateral private.community_totals(z.city, z.starts_at, z.ends_at, false) t
     where z.id = k.season_id and t.community_id = k.community_id) o on true
 where s.id = r.season_id and k.season_id = r.season_id and k.community_id = r.community_id
   and exists (select 1 from public.event_attendance a join public.events e on e.id = a.event_id
                where e.audience = 'women' and a.created_at >= s.starts_at and a.created_at < s.ends_at);

create or replace function public.community_board(p_city text, p_season text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
  v_starts timestamptz := private.season_start(p_season);
  v_season public.seasons;
  v_woman boolean := private.is_verified_woman(v_viewer);
  v_verified boolean := private.is_verified(v_viewer);
begin
  select s.* into v_season from public.seasons s where s.city = p_city and s.starts_at = v_starts;
  if not found then
    -- As in season_board: a new month has a board before its season has a row.
    if v_starts <> private.season_start(null)
       or not exists (select 1 from public.cafes c where c.city = p_city and c.status = 'live') then
      return null;
    end if;
    v_season.city := p_city;
    v_season.starts_at := v_starts;
    v_season.ends_at := ((v_starts at time zone 'Asia/Karachi') + interval '1 month')
                        at time zone 'Asia/Karachi';
  end if;

  return jsonb_build_object(
    'season', private.season_month(v_season.starts_at),
    'city', v_season.city,
    'starts_at', v_season.starts_at,
    'ends_at', v_season.ends_at,
    'closed', v_season.closed_at is not null,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'rank', b.place,
               'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind),
               'events', b.events,
               'cafes', (select coalesce(jsonb_agg(c.name order by c.name), '[]'::jsonb) from public.cafes c where v_verified and c.id = any (b.cafe_ids)),
               'attended', b.attended,
               'yours', exists (select 1 from public.community_members x
                                 where x.community_id = m.id and x.user_id = v_viewer)
             ) order by b.place)
        from (
          -- Without the hidden ones, and with no gap where they were.
          select x.*, row_number() over (order by x.rank) as place
            from (
              select t.community_id, t.rank, t.attended, t.events, t.cafe_ids
                from private.community_totals(v_season.city, v_season.starts_at, v_season.ends_at, v_woman) t
               where v_season.closed_at is null
              union all
              select r.community_id, o.rank, o.attended, o.events, o.cafe_ids
                from public.community_season_results r
                cross join lateral (
                  select r.rank, r.attended, r.events, r.cafe_ids where v_woman or r.open_attended is null
                  union all
                  select r.open_rank, r.open_attended, r.open_events, r.open_cafe_ids where not v_woman and r.open_attended > 0
                ) o
               where r.season_id = v_season.id and v_season.closed_at is not null
            ) x
            join public.communities h on h.id = x.community_id and h.hidden_at is null
        ) b
        join public.communities m on m.id = b.community_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function
  private.walk_in_open(public.events), private.my_place(public.events, uuid),
  private.event_item(public.events, uuid, text), private.event_button_kind(public.events, uuid, text),
  private.event_cancelled(public.events), private.community_totals(text, timestamptz, timestamptz, boolean),
  private.announcement_there(uuid, public.announcements), private.announcement_hidden(uuid, public.announcements)
  from public, anon, authenticated;
revoke all on function
  public.community_events(uuid), public.event_page(uuid), public.my_events(), public.event_check_in(uuid),
  public.owner_event_run(uuid)
  from public, anon, authenticated;
-- A link to an event opens signed out as well. It says no more than to somebody who is not verified.
grant execute on function public.community_events(uuid), public.event_page(uuid) to anon, authenticated, service_role;
grant execute on function public.my_events(), public.event_check_in(uuid), public.owner_event_run(uuid)
  to authenticated, service_role;
