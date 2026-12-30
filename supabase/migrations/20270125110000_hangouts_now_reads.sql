-- "Start a hangout", second part: what the app reads (docs/contracts/hangouts.md, docs/contracts/check-in.md).
--
--   hangouts_near      new: the line above the map and its list
--   my_hangouts        own_now and on_now beside own, yours and open
--   hangout_page, hangout_requests and every row: now, until, where, coming
--   my_check_in and every answer of its shape: hangout {id, title, waiting}
--   friends_at_cafes   also who did not say yes, while their own hangout is on, to who may see that hangout
--
-- Not verified means: title, day and area. So for them nothing moves at the minute a planned hangout begins: it stays in
-- their lists until its day is over, and they stand by day, not by hour.
--
-- Replaced: private.hangout_item (20270111110000_deleted_titles_notices.sql), private.hangout_page_of, public.my_hangouts,
-- private.my_hangouts_data (20270102110000_hangout_reads.sql), private.check_in_item, public.friends_at_cafes
-- (20270123100000_check_ins.sql).

-- The first moment of a day in Lahore, as many days from today.
create function private.lahore_midnight(p_days integer default 0)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') + p_days * interval '1 day') at time zone 'Asia/Karachi'
$$;

-- A hangout as this person sees it, or null when it is not available to them. where is the place's name, from
-- private.hangout_place like everything about the place, and null for whoever may not know it.
create or replace function private.hangout_item(p_viewer uuid, h private.hangouts)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_access constant text := private.hangout_access(p_viewer, h);
  v_locked constant boolean := v_access = 'locked';
  v_now constant boolean := h.ends_at is not null;
  v_status text := private.hangout_status(h);
  v_state constant text := private.hangout_state_of(p_viewer, h.id);
  v_in constant boolean := v_access in ('starter', 'going');
  v_joinable constant boolean := private.hangout_joinable(h);
  v_going constant integer := private.hangout_going(h.id);
  v_place jsonb;
  v_mine text := 'none';
  v_button text;
  v_item jsonb;
begin
  -- One that was on now and is over is the same as one that is not available, but for who was in it or asked. Otherwise a
  -- friend could tell "she left" from "she hid me".
  if v_access = 'none' or (v_now and not v_joinable and not v_in and v_state is null) then
    return null;
  end if;
  -- Only the day is theirs to know, so it is over when the day is.
  if v_locked and not v_now and v_status <> 'cancelled' then
    v_status := case when h.starts_at >= private.lahore_midnight() then 'coming' else 'over' end;
  end if;

  if v_in then
    v_mine := v_access;
  elsif v_access = 'open' and v_state = 'asked' and v_joinable then
    v_mine := 'asked';
  elsif v_access = 'open' and v_state in ('declined', 'removed') then
    v_mine := 'declined';
  end if;

  if v_access <> 'starter' then
    v_button := case
      when v_status = 'cancelled' then 'cancelled'
      when v_access = 'going' and v_status = 'on' then 'youAreGoing'
      when not v_joinable and not (v_locked and v_status = 'coming') then 'over'
      when v_access in ('locked', 'friend') then 'verify'
      when v_mine = 'going' then 'youAreGoing'
      when v_mine = 'asked' then 'requestSent'
      when v_mine = 'declined' then null
      when v_going >= h.people then 'full'
      else 'ask' end;
  end if;

  v_place := private.hangout_place(p_viewer, h);
  v_item := jsonb_build_object('id', h.id, 'title', private.hangout_title(h), 'verify', v_locked, 'status', v_status,
    'now', v_now, 'until', null, 'where', coalesce(v_place #>> '{cafe,name}', v_place ->> 'name'), 'coming', null,
    'day', private.lahore_date(h.starts_at),
    'area', case when v_place is not null then h.area else private.hangout_shown_area(h.area, h.city) end, 'city', h.city,
    'mine', jsonb_build_object('status', v_mine),
    'button', case when v_button is not null then jsonb_build_object('kind', v_button) end);
  if v_locked then
    return v_item;
  end if;

  return v_item || jsonb_build_object(
      'starts_at', h.starts_at, 'women_only', h.women_only,
      -- A friend who is not verified reads how many places are left. With how many there are, that would count who is going.
      'people', case when v_access <> 'friend' then h.people end, 'going', case when v_access <> 'friend' then v_going end,
      'places_left', greatest(0, h.people - v_going),
      -- Once it is over, when that was is for those who were in it: it can be the minute the starter left the café.
      'until', case when v_in or v_status = 'on' then h.ends_at end,
      -- Once it began or was cancelled, who it was is for those who were in it. One that is on now has just begun.
      'starter', case when v_in or v_joinable then private.hangout_person(p_viewer, h.starter_id) end)
    || case when v_access = 'starter' then jsonb_build_object(
         'waiting', (select count(*) from private.hangout_waiting(h)),
         'coming', (select coalesce(jsonb_agg(private.first_name(g.user_id) order by g.accepted_at, g.asked_at, g.id), '[]'::jsonb)
                      from private.hangout_people g where g.hangout_id = h.id and g.state = 'accepted' and g.user_id is not null))
       else '{}'::jsonb end;
end;
$$;

create or replace function private.hangout_page_of(p_viewer uuid, p_hangout_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  h private.hangouts;
  v_access text;
  v_item jsonb;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id;
  if not found then
    return null;
  end if;
  v_access := private.hangout_access(p_viewer, h);
  v_item := private.hangout_item(p_viewer, h);
  if v_item is null or v_access = 'locked' then
    return v_item;
  end if;
  return v_item || jsonb_build_object(
    'guests', (
      select coalesce(jsonb_agg(private.hangout_person(p_viewer, g.user_id) order by g.accepted_at, g.asked_at, g.id), '[]'::jsonb)
        from private.hangout_people g
       where g.hangout_id = h.id and g.state = 'accepted' and g.user_id is not null and g.user_id <> p_viewer
         -- To others only before a planned one begins. Who is at a café now is for the people who are in it.
         and (v_access in ('starter', 'going') or private.hangout_status(h) = 'coming')
         -- Who is going is for people who are verified, also among the starter's friends.
         and v_access <> 'friend'
         -- The starter needs everybody here, to be able to remove them.
         and (v_access = 'starter' or not private.kept_apart(p_viewer, g.user_id))),
    'place', private.hangout_place(p_viewer, h),
    'chat_id', (
      select c.id from private.chats c
       where c.hangout_id = h.id and v_access in ('starter', 'going')
         and exists (select 1 from private.chats_of(p_viewer, c.id))));
end;
$$;

-- What this person could still join, or could once they are verified: not their own, none they asked for or are going to,
-- none they were declined from, and none that is full. p_until bounds the start of a planned one. For my_hangouts and
-- hangouts_near, which put them in the same order: on now first, then by time, and what is locked by day alone.
create function private.hangouts_to_join(p_user uuid, p_until timestamptz, p_max integer)
returns table (item jsonb, area_group text, is_now boolean, place integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_verified constant boolean := private.is_verified(p_user);
begin
  return query
    with found as materialized (
      select x.id, x.starts_at, x.ends_at, x.area, x.city, a.access, private.hangout_item(p_user, x) as item
        from private.hangouts x
        cross join lateral (select private.hangout_access(p_user, x) as access) a
       where x.cancelled_at is null
         and (x.ends_at > now()
              or (x.ends_at is null and x.starts_at < coalesce(p_until, 'infinity')
                  and case when v_verified then x.starts_at > now() else x.starts_at >= private.lahore_midnight() end))
         and a.access in ('open', 'friend', 'locked')
         and coalesce(private.hangout_state_of(p_user, x.id), 'none') not in ('asked', 'accepted', 'declined', 'removed')
         and private.hangout_going(x.id) < x.people
    ), ordered as (
      select f.*, row_number() over (partition by f.ends_at is not null
               order by case when f.access <> 'locked' then f.starts_at else private.lahore_midnight(private.lahore_date(f.starts_at) - private.lahore_date(now())) end,
                        f.id)::integer as place
        from found f
    )
    select o.item, case when o.item ->> 'area' is not null then private.area_group(o.area, o.city) end, o.ends_at is not null, o.place
      from ordered o
     where o.place <= p_max;
end;
$$;

-- The tab (21.1). own: their planned one. own_now: their own that is on. on_now: what is on now, their own first, then where
-- they are going or asked, then what they can join. yours and open: planned ones.
create or replace function public.my_hangouts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_max constant integer := 100;
  v_user uuid := private.chat_me();
begin
  if private.is_suspended(v_user) then
    return jsonb_build_object('access', 'suspended', 'own', null, 'own_now', null, 'on_now', '[]'::jsonb, 'yours', '[]'::jsonb,
                              'open', '[]'::jsonb);
  end if;
  return (
    with mine as materialized (
      select h.id, h.starts_at, h.ends_at, private.hangout_access(v_user, h) as access, private.hangout_item(v_user, h) as item
        from private.hangouts_with(v_user) w(id)
        join private.hangouts h on h.id = w.id
       where (private.hangout_status(h) in ('coming', 'on') and private.hangout_access(v_user, h) in ('starter', 'going'))
          or (private.hangout_joinable(h) and private.hangout_state_of(v_user, h.id) = 'asked'
              and private.hangout_access(v_user, h) = 'open')
    ), others as materialized (
      select * from private.hangouts_to_join(v_user, null, c_max)
    )
    select jsonb_build_object(
      'access', case when private.is_verified(v_user) then 'ok' else 'verify' end,
      'own', (select m.id from mine m where m.access = 'starter' and m.ends_at is null and m.starts_at > now()
               order by m.starts_at, m.id limit 1),
      'own_now', (select m.id from mine m where m.access = 'starter' and m.ends_at is not null limit 1),
      'on_now', (
        select coalesce(jsonb_agg(t.item order by t.first, t.at, t.place, t.id), '[]'::jsonb)
          from (select m.item, case m.access when 'starter' then 0 else 1 end as first, m.starts_at as at, 0 as place, m.id
                  from mine m where m.ends_at is not null
                union all
                select o.item, 2, null, o.place, null from others o where o.is_now) t),
      'yours', (select coalesce(jsonb_agg(m.item order by m.starts_at, m.id), '[]'::jsonb) from mine m where m.ends_at is null),
      'open', (select coalesce(jsonb_agg(o.item order by o.place), '[]'::jsonb) from others o where not o.is_now)));
end;
$$;

-- The line above the map and the list behind it (docs/LAUNCH-FLOWS.md, flow 3), for the whole city and the next 7 days,
-- today among them. The phone is not asked where it is: it picks its own neighbourhood's group from the answer.
--   groups     every neighbourhood with a café, by group: the same for everybody
--   hangouts   what the person could still join, or for somebody not verified what they could then
--   events     for people who are not verified: the events of the week that are not women-only, with what they may know
--              of one (D125). Verified people see events on the map.
create function public.hangouts_near()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_max constant integer := 100;
  c_days constant integer := 7;
  v_user constant uuid := private.chat_me();
  v_until constant timestamptz := private.lahore_midnight(c_days);
  v_verified constant boolean := private.is_verified(v_user);
begin
  if private.is_suspended(v_user) then
    return jsonb_build_object('access', 'suspended', 'groups', '[]'::jsonb, 'hangouts', '[]'::jsonb, 'events', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'access', case when v_verified then 'ok' else 'verify' end,
    'groups', (
      select coalesce(jsonb_agg(jsonb_build_object('group', g.area_group, 'areas', g.areas) order by g.area_group), '[]'::jsonb)
        from (select a.area_group, jsonb_agg(distinct a.area) as areas
                from (select t.area, private.area_group(t.area, t.city) as area_group
                        from (select distinct c.area, c.city from public.cafes c where c.status = 'live') t) a
               group by a.area_group) g),
    'hangouts', (
      select coalesce(jsonb_agg(o.item || jsonb_build_object('group', o.area_group) order by o.is_now desc, o.place), '[]'::jsonb)
        from private.hangouts_to_join(v_user, v_until, c_max) o),
    'events', case when v_verified then '[]'::jsonb else (
      select coalesce(jsonb_agg(t.item order by t.day, t.id), '[]'::jsonb)
        from (
          select e.id, private.lahore_date(e.starts_at) as day, jsonb_build_object(
                   'id', e.id, 'title', private.shown_title(e, 'locked'), 'day', private.lahore_date(e.starts_at),
                   'area', private.shown_area(e, 'locked'),
                   -- Where the neighbourhood would say which café it is, the city stands alone, and so does the group.
                   'group', case when not private.area_tells(c.id) then private.area_group(c.area, c.city) end,
                   'community', jsonb_build_object('id', m.id, 'name', m.name, 'mark', m.mark)) as item
            from public.events e
            join public.communities m on m.id = e.community_id
            join public.cafes c on c.id = e.cafe_id
           where e.status = 'confirmed' and private.event_state(e) = 'confirmed' and e.audience <> 'women'
             and e.starts_at >= private.lahore_midnight() and e.starts_at < v_until
             and private.event_access(v_user, e) <> 'none'
           order by private.lahore_date(e.starts_at), e.id
           limit c_max) t) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- The check-in
-- ---------------------------------------------------------------------------

-- As in 20270123100000_check_ins.sql, with the person's own hangout that is on now: {id, title, waiting} or null.
create or replace function private.check_in_item(p_check_in private.check_ins)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_check_in.id,
    'cafe', (select jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area)
               from public.cafes c where c.id = p_check_in.cafe_id),
    'at', p_check_in.created_at,
    'until', p_check_in.ends_at,
    'share', p_check_in.share,
    'answer', p_check_in.answer,
    'on', p_check_in.left_at is null and p_check_in.ends_at > now(),
    'hangout', case when p_check_in.left_at is null and p_check_in.ends_at > now() then (
      select jsonb_build_object('id', h.id, 'title', h.title, 'waiting', (select count(*) from private.hangout_waiting(h)))
        from private.hangouts h
       where h.starter_id = p_check_in.user_id and private.hangout_is_now(h)) end)
$$;

-- As in 20270123100000_check_ins.sql: who said yes, for the two hours of a check-in. And whoever has a hangout on now,
-- whatever they said, for as long as it is on, to the friends who may see where it is: private.hangout_place decides that.
-- A friend who may not see the hangout (a women-only one, or they hid each other) gets the two hours of the check-in and
-- no more, so that its longer end does not say that there is one.
create or replace function public.friends_at_cafes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  if private.is_suspended(v_user) or private.is_banned(v_user) then
    return jsonb_build_object('friends', '[]'::jsonb);
  end if;
  return (
    -- First who is anywhere, along the index, so that the questions about a person are asked for those few.
    with here as materialized (
      select k.user_id, k.cafe_id, k.share, k.ends_at, least(k.ends_at, k.created_at + interval '2 hours') as two_hours
        from (select case when x.person_a = v_user then x.person_b else x.person_a end as friend_id
                from private.friends x where v_user in (x.person_a, x.person_b)) f
        join private.check_ins k on k.user_id = f.friend_id and k.left_at is null
       where k.ends_at > now()
    ), hosting as materialized (
      select h.user_id
        from here h
       where exists (select 1 from private.hangouts x
                      where x.starter_id = h.user_id and private.hangout_is_now(x) and private.hangout_place(v_user, x) is not null)
    ), shown as (
      select h.user_id, h.cafe_id,
             case when h.user_id in (select g.user_id from hosting g) then h.ends_at
                  when h.share and h.two_hours > now() then h.two_hours end as until
        from here h
    ), seen as materialized (
      select s.cafe_id, s.until, private.person_tag(v_user, s.user_id) as person
        from shown s
       where s.until is not null
         and private.are_friends(v_user, s.user_id)
         and private.is_person(s.user_id)
         and not private.is_suspended(s.user_id)
         and not private.is_banned(s.user_id)
    )
    select jsonb_build_object('friends', coalesce(jsonb_agg(jsonb_build_object(
             'person', s.person,
             'cafe', jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area),
             'until', s.until)
             order by lower(s.person ->> 'name'), s.person ->> 'id'), '[]'::jsonb))
      from seen s
      join public.cafes c on c.id = s.cafe_id and c.status = 'live');
end;
$$;

-- ---------------------------------------------------------------------------
-- Export my data (7.3)
-- ---------------------------------------------------------------------------

-- As in 20270102110000_hangout_reads.sql. ends_at: until when one that is on now was on. The area of other people's is the
-- one a stranger reads: somebody who only asked was never told more.
create or replace function private.my_hangouts_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'started', (
      select coalesce(jsonb_agg(jsonb_build_object('title', h.title, 'starts_at', h.starts_at, 'ends_at', h.ends_at,
               'people', h.people, 'women_only', h.women_only, 'area', h.area, 'city', h.city, 'place', coalesce(p.name, c.name),
               'lat', p.lat, 'lon', p.lon, 'created_at', h.created_at, 'cancelled_at', h.cancelled_at)
               order by h.created_at, h.id), '[]'::jsonb)
        from private.hangouts h
        left join private.hangout_places p on p.hangout_id = h.id
        left join public.cafes c on c.id = p.cafe_id
       where h.starter_id = p_user),
    'asked', (
      select coalesce(jsonb_agg(jsonb_build_object('day', private.lahore_date(h.starts_at),
               'area', private.hangout_shown_area(h.area, h.city), 'city', h.city,
               'state', case q.state when 'removed' then 'declined' else q.state end,
               'asked_at', q.asked_at, 'accepted_at', q.accepted_at, 'ended_at', q.ended_at)
               order by q.asked_at, q.id), '[]'::jsonb)
        from private.hangout_people q join private.hangouts h on h.id = q.hangout_id
       where q.user_id = p_user))
$$;

revoke all on function
  private.lahore_midnight(integer), private.hangouts_to_join(uuid, timestamptz, integer), private.check_in_item(private.check_ins)
  from public, anon, authenticated;

-- Who waits, for the starter: with the kind and the end, as in hangout_item.
do $$
declare
  c_was constant text := '''status'', private.hangout_status(h),';
  v_body text := pg_get_functiondef('private.hangout_requests_of(private.hangouts)'::regprocedure);
begin
  if array_length(string_to_array(v_body, c_was), 1) <> 2 then
    raise exception 'private.hangout_requests_of has another text';
  end if;
  execute replace(v_body, c_was, c_was || ' ''now'', h.ends_at is not null, ''until'', h.ends_at,');
end $$;

revoke all on function public.hangouts_near() from public, anon, authenticated;
grant execute on function public.hangouts_near() to authenticated, service_role;
