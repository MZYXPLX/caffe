-- The hangouts of a busy evening, faster (docs/LOAD.md). Every answer stays the same.
--
-- The line above the map and the Hangouts tab look at every hangout that is open, each minute, on every phone. For each one the
-- server asked nine times what this person may see of it, and each of those asked again who the person is: not deleted, not
-- banned, not suspended, verified, a woman. Now that is asked once for an answer:
--
--   private.hangout_viewer_of(user)           who looks: everything about them that decides what they see
--   private.hangout_access_of(viewer, h)      what hangout_access said. hangout_access(user, h) asks this one
--   private.hangout_tie_of(viewer, person)    what hangout_tie said, and the same for the others below
--
-- Where somebody only has the person's id, the functions with the old names are still there, and are the new ones underneath.
-- hangout_place and hangout_person were written in sql, which Postgres plans again for every row (supabase/README.md).

create type private.hangout_viewer as (
  id uuid,
  is_there boolean,
  banned boolean,
  suspended boolean,
  verified boolean,
  woman boolean,
  -- Whether there is anybody they blocked or hid, or who did that to them.
  apart boolean);

create function private.hangout_viewer_of(p_user uuid)
returns private.hangout_viewer
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v private.hangout_viewer;
begin
  v.id := p_user;
  v.is_there := private.is_person(p_user);
  v.banned := private.is_banned(p_user);
  v.suspended := private.is_suspended(p_user);
  v.verified := private.is_verified(p_user);
  v.woman := v.verified and private.is_verified_woman(p_user);
  v.apart := exists (select 1 from private.person_blocks k where k.user_id = p_user or k.blocked_user_id = p_user)
          or exists (select 1 from public.hidden_people k where k.user_id = p_user or k.hidden_user_id = p_user);
  return v;
end;
$$;

-- Who looks, for one other person. What a friend may see does not hang on the rest, and lists of friends and chats ask for each.
create function private.hangout_viewer_for(p_user uuid, p_person uuid)
returns private.hangout_viewer
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v private.hangout_viewer;
begin
  if not private.are_friends(p_user, p_person) then
    return private.hangout_viewer_of(p_user);
  end if;
  v.id := p_user;
  v.is_there := private.is_person(p_user);
  v.apart := true;
  return v;
end;
$$;

create function private.hangout_access_of(v private.hangout_viewer, h private.hangouts)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if h.id is null or not v.is_there or v.banned then
    return 'none';
  elsif h.starter_id = v.id then
    return 'starter';
  elsif v.suspended or (h.women_only and not v.woman) then
    return 'none';
  -- Hiding takes nobody out of a hangout they are both in; a block does.
  elsif v.verified and private.hangout_state_of(v.id, h.id) = 'accepted' then
    return case when v.apart and private.blocked_between(v.id, h.starter_id) then 'none' else 'going' end;
  elsif v.apart and (private.kept_apart(v.id, h.starter_id)
      or (h.ends_at is null and exists (select 1 from private.hangout_people g
           where g.hangout_id = h.id and g.state = 'accepted' and private.blocked_between(v.id, g.user_id)))) then
    return 'none';
  elsif v.verified then
    return 'open';
  elsif private.hangout_is_now(h) and private.are_friends(v.id, h.starter_id) then
    return 'friend';
  end if;
  return 'locked';
end;
$$;

create or replace function private.hangout_access(p_user uuid, h private.hangouts)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return private.hangout_access_of(private.hangout_viewer_of(p_user), h);
end;
$$;

/* Where it is, for somebody whose access is known. */
create function private.hangout_place_of(v private.hangout_viewer, p_access text, h private.hangouts)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not (case p_access
      when 'starter' then true
      when 'going' then private.hangout_status(h) in ('coming', 'on')
      when 'friend' then private.hangout_is_now(h)
      when 'open' then private.hangout_is_now(h) and private.are_friends(v.id, h.starter_id)
      else false end) then
    return null;
  end if;
  return (
    select case when c.id is not null
      then jsonb_build_object('kind', 'cafe', 'cafe', jsonb_build_object(
        'id', c.id, 'brand_id', c.brand_id, 'name', c.name, 'area', c.area, 'city', c.city, 'address', c.address,
        'lat', extensions.st_y(c.location::extensions.geometry), 'lon', extensions.st_x(c.location::extensions.geometry)))
      else jsonb_build_object('kind', 'elsewhere', 'name', p.name, 'lat', p.lat, 'lon', p.lon) end
      from private.hangout_places p
      left join public.cafes c on c.id = p.cafe_id
     where p.hangout_id = h.id);
end;
$$;

create or replace function private.hangout_place(p_user uuid, h private.hangouts)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v constant private.hangout_viewer := private.hangout_viewer_of(p_user);
begin
  return private.hangout_place_of(v, private.hangout_access_of(v, h), h);
end;
$$;

create function private.hangout_tie_of(v private.hangout_viewer, p_person uuid)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if private.are_friends(v.id, p_person) then
    return 'together';
  end if;
  return (
    select case
        when bool_or(t.together) then 'together'
        when bool_or(t.seen) then 'seen'
        -- A name in the chat of one that is over, for as long as both can read it.
        when exists (select 1
                       from private.chats c
                       join private.chat_members x on x.chat_id = c.id and x.user_id = v.id and x.left_at is null
                       join private.chat_members y on y.chat_id = c.id and y.user_id = p_person and y.left_at is null
                      where c.kind = 'group') then 'seen'
      end
      from (
        select a.access in ('starter', 'going') and a.person_in
               or (a.joinable and a.access = 'starter' and a.person_state = 'asked' and a.person_access = 'open')
               or (a.joinable and a.access = 'open' and a.person_starts and a.viewer_state = 'asked') as together,
               a.joinable and a.access = 'open' and (a.person_starts or (a.person_in and a.planned)) as seen
          from (
            select private.hangout_joinable(h) as joinable, h.ends_at is null as planned,
                   private.hangout_access_of(v, h) as access,
                   private.hangout_state_of(v.id, h.id) as viewer_state,
                   h.starter_id = p_person as person_starts,
                   coalesce(h.starter_id = p_person, false) or coalesce(o.state = 'accepted', false) as person_in,
                   o.state as person_state,
                   case when o.state = 'asked' then private.hangout_access(p_person, h) end as person_access
              from private.hangouts_with(p_person) w(id)
              join private.hangouts h on h.id = w.id
              left join private.hangout_people o on o.hangout_id = h.id and o.user_id = p_person
             where private.hangout_status(h) in ('coming', 'on')
          ) a
      ) t
  );
end;
$$;

create or replace function private.hangout_tie(p_viewer uuid, p_person uuid)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return private.hangout_tie_of(private.hangout_viewer_for(p_viewer, p_person), p_person);
end;
$$;

-- p_seen: the caller knows already that the person's name is in front of them, on a hangout they may see. Then that is not looked for.
create function private.may_open_page_of(v private.hangout_viewer, p_person uuid, p_seen boolean default false)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not v.is_there or not private.is_person(p_person) then
    return false;
  elsif v.id = p_person then
    return true;
  elsif v.apart and private.kept_apart(v.id, p_person) then
    return false;
  end if;
  return case coalesce((select s.visibility from private.page_settings s where s.user_id = p_person), 'everyone')
    when 'everyone' then p_seen or private.hangout_tie_of(v, p_person) is not null
    when 'hangouts' then coalesce(private.hangout_tie_of(v, p_person) = 'together', false)
    else false end;
end;
$$;

create or replace function private.may_open_page(p_viewer uuid, p_person uuid)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return private.may_open_page_of(private.hangout_viewer_for(p_viewer, p_person), p_person);
end;
$$;

create function private.person_tag_of(v private.hangout_viewer, p_person uuid, p_seen boolean default false)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_person(p_person) then
    return null;
  end if;
  return jsonb_build_object('id', p_person, 'name', private.first_name(p_person),
    'initials', private.initials(private.customer_name(p_person)),
    'photo', null,
    'picture', case when private.may_open_page_of(v, p_person, p_seen) then (
      select t.picture_path from private.verification_tries t
       where t.user_id = p_person and t.state = 'approved' and t.checker <> 'sample') end);
end;
$$;

create or replace function private.person_tag(p_viewer uuid, p_person uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return private.person_tag_of(private.hangout_viewer_for(p_viewer, p_person), p_person);
end;
$$;

create function private.hangout_person_of(v private.hangout_viewer, p_person uuid, p_seen boolean default false)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return (
    select private.person_tag_of(v, p_person, p_seen) || jsonb_build_object(
      'since', private.season_month(u.created_at),
      'communities', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind) order by c.name, c.id), '[]'::jsonb)
          from private.person_communities(p_person) c where u.show_name))
      from public.users u where u.id = p_person);
end;
$$;

create or replace function private.hangout_person(p_viewer uuid, p_person uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return private.hangout_person_of(private.hangout_viewer_for(p_viewer, p_person), p_person);
end;
$$;

create function private.hangout_item_of(v private.hangout_viewer, h private.hangouts)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_access constant text := private.hangout_access_of(v, h);
  v_locked constant boolean := v_access = 'locked';
  v_now constant boolean := h.ends_at is not null;
  v_status text := private.hangout_status(h);
  v_state constant text := private.hangout_state_of(v.id, h.id);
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

  v_place := private.hangout_place_of(v, v_access, h);
  v_item := jsonb_build_object('id', h.id, 'title', case when h.starter_id is null then 'A hangout' else h.title end,
    'verify', v_locked, 'status', v_status,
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
      'starter', case when v_in or v_joinable then private.hangout_person_of(v, h.starter_id,
        v_status in ('coming', 'on') and (v_in or (v_access = 'open' and v_joinable))) end)
    || case when v_access = 'starter' then jsonb_build_object(
      'waiting', (select count(*) from private.hangout_waiting(h)),
      'coming', (select coalesce(jsonb_agg(private.first_name(g.user_id) order by g.accepted_at, g.asked_at, g.id), '[]'::jsonb)
                   from private.hangout_people g where g.hangout_id = h.id and g.state = 'accepted' and g.user_id is not null))
      else '{}'::jsonb end;
end;
$$;

create or replace function private.hangout_item(p_viewer uuid, h private.hangouts)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return private.hangout_item_of(private.hangout_viewer_of(p_viewer), h);
end;
$$;

create or replace function private.hangouts_to_join(p_user uuid, p_until timestamptz, p_max integer)
returns table (item jsonb, area_group text, is_now boolean, place integer)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v constant private.hangout_viewer := private.hangout_viewer_of(p_user);
begin
  return query
  with found as materialized (
    select x.id, x.starts_at, x.ends_at, x.area, x.city, a.access, private.hangout_item_of(v, x) as item
      from private.hangouts x
      cross join lateral (select private.hangout_access_of(v, x) as access) a
     where x.cancelled_at is null
       and (x.ends_at > now()
            or (x.ends_at is null and x.starts_at < coalesce(p_until, 'infinity')
                and case when v.verified then x.starts_at > now() else x.starts_at >= private.lahore_midnight() end))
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

create or replace function public.my_hangouts()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  c_max constant integer := 100;
  v_user uuid := private.chat_me();
  v constant private.hangout_viewer := private.hangout_viewer_of(v_user);
begin
  if v.suspended then
    return jsonb_build_object('access', 'suspended', 'own', null, 'own_now', null, 'on_now', '[]'::jsonb, 'yours', '[]'::jsonb,
      'open', '[]'::jsonb);
  end if;
  return (
    with mine as materialized (
      select h.id, h.starts_at, h.ends_at, private.hangout_access_of(v, h) as access, private.hangout_item_of(v, h) as item
        from private.hangouts_with(v_user) w(id)
        join private.hangouts h on h.id = w.id
       where (private.hangout_status(h) in ('coming', 'on') and private.hangout_access_of(v, h) in ('starter', 'going'))
          or (private.hangout_joinable(h) and private.hangout_state_of(v_user, h.id) = 'asked'
              and private.hangout_access_of(v, h) = 'open')
    ), others as materialized (
      select * from private.hangouts_to_join(v_user, null, c_max)
    )
    select jsonb_build_object(
      'access', case when v.verified then 'ok' else 'verify' end,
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

create or replace function private.hangout_page_of(p_viewer uuid, p_hangout_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  h private.hangouts;
  v private.hangout_viewer;
  v_access text;
  v_item jsonb;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id;
  if not found then
    return null;
  end if;
  v := private.hangout_viewer_of(p_viewer);
  v_access := private.hangout_access_of(v, h);
  v_item := private.hangout_item_of(v, h);
  if v_item is null or v_access = 'locked' then
    return v_item;
  end if;
  return v_item || jsonb_build_object(
    'guests', (
      select coalesce(jsonb_agg(private.hangout_person_of(v, g.user_id) order by g.accepted_at, g.asked_at, g.id), '[]'::jsonb)
        from private.hangout_people g
       where g.hangout_id = h.id and g.state = 'accepted' and g.user_id is not null and g.user_id <> p_viewer
         -- To others only before a planned one begins. Who is at a café now is for the people who are in it.
         and (v_access in ('starter', 'going') or private.hangout_status(h) = 'coming')
         -- Who is going is for people who are verified, also among the starter's friends.
         and v_access <> 'friend'
         -- The starter needs everybody here, to be able to remove them.
         and (v_access = 'starter' or not private.kept_apart(p_viewer, g.user_id))),
    'place', private.hangout_place_of(v, v_access, h),
    'chat_id', (
      select c.id from private.chats c
       where c.hangout_id = h.id and v_access in ('starter', 'going')
         and exists (select 1 from private.chats_of(p_viewer, c.id))));
end;
$$;

revoke all on function
  private.hangout_viewer_of(uuid), private.hangout_viewer_for(uuid, uuid),
  private.hangout_access_of(private.hangout_viewer, private.hangouts),
  private.hangout_place_of(private.hangout_viewer, text, private.hangouts),
  private.hangout_tie_of(private.hangout_viewer, uuid),
  private.may_open_page_of(private.hangout_viewer, uuid, boolean),
  private.person_tag_of(private.hangout_viewer, uuid, boolean),
  private.hangout_person_of(private.hangout_viewer, uuid, boolean),
  private.hangout_item_of(private.hangout_viewer, private.hangouts)
from public, anon, authenticated;
