-- A block takes somebody out of a hangout that has not begun (private.hangouts_blocked). In one that has, they stay in it for
-- everybody else, and for the person who started it they are gone, whoever of the two blocked: not in the list, not among the
-- names, and not in the count. So it reads as for somebody who left (docs/contracts/hangouts.md).
--
--   private.hangout_guests   who is going, for the person who looks
--
-- Replaced, with only this change:
--   private.hangout_item_of, private.hangout_page_of   from 20270219100000_load_hangouts.sql
--   private.hangout_requests_of                     from 20270102110000_hangout_reads.sql, with what
--                                                   20270125110000_hangouts_now_reads.sql put into it
--   public.remove_from_hangout                      from 20270102120000_hangout_changes.sql: it answers for them as for
--                                                   somebody who left

create function private.hangout_guests(p_viewer uuid, h private.hangouts)
returns setof private.hangout_people
language sql
stable
security definer
set search_path = ''
as $$
  select g.*
    from private.hangout_people g
   where g.hangout_id = h.id and g.state = 'accepted'
     and not (p_viewer is not distinct from h.starter_id and g.user_id is not null and private.blocked_between(h.starter_id, g.user_id))
$$;
revoke all on function private.hangout_guests(uuid, private.hangouts) from public, anon, authenticated;

create or replace function private.hangout_item_of(v private.hangout_viewer, h private.hangouts)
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
  v_going constant integer := case when h.starter_id = v.id then (select count(*) from private.hangout_guests(v.id, h))
    else private.hangout_going(h.id) end;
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
                   from private.hangout_guests(v.id, h) g where g.user_id is not null))
      else '{}'::jsonb end;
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
        from private.hangout_guests(p_viewer, h) g
       where g.user_id is not null and g.user_id <> p_viewer
         -- To others only before a planned one begins. Who is at a café now is for the people who are in it.
         and (v_access in ('starter', 'going') or private.hangout_status(h) = 'coming')
         -- Who is going is for people who are verified, also among the starter's friends.
         and v_access <> 'friend'
         -- The starter needs everybody here, also whom they hid, to be able to remove them.
         and (v_access = 'starter' or not private.kept_apart(p_viewer, g.user_id))),
    'place', private.hangout_place_of(v, v_access, h),
    'chat_id', (
      select c.id from private.chats c
       where c.hangout_id = h.id and v_access in ('starter', 'going')
         and exists (select 1 from private.chats_of(p_viewer, c.id))));
end;
$$;

create or replace function private.hangout_requests_of(h private.hangouts)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', h.id, 'title', h.title, 'status', private.hangout_status(h),
    'now', h.ends_at is not null, 'until', h.ends_at, 'people', h.people,
    'going', (select count(*) from private.hangout_guests(h.starter_id, h)),
    'full', (select count(*) from private.hangout_guests(h.starter_id, h)) >= h.people,
    'waiting', (
      select coalesce(jsonb_agg(private.hangout_person(h.starter_id, w.user_id) || jsonb_build_object('asked_at', w.asked_at)
                                order by w.asked_at, w.id), '[]'::jsonb)
        from private.hangout_waiting(h) w),
    'guests', (
      select coalesce(jsonb_agg(private.hangout_person(h.starter_id, g.user_id) || jsonb_build_object('accepted_at', g.accepted_at)
                                order by g.accepted_at, g.asked_at, g.id), '[]'::jsonb)
        from private.hangout_guests(h.starter_id, h) g
       where g.user_id is not null))
$$;

create or replace function public.remove_from_hangout(p_hangout_id uuid, p_person_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts := private.lock_my_hangout(v_user, p_hangout_id);
  v_state text := private.hangout_state_of(p_person_id, h.id);
begin
  if v_state = 'accepted' and not private.blocked_between(v_user, p_person_id) then
    perform private.require_hangout_open(h, true);
    perform private.take_out_of_hangout(h, p_person_id, 'removed');
  elsif v_state is null or v_state not in ('removed', 'left', 'accepted') then
    perform private.refuse_event('P0002', 'not_found', 'this person is not going');
  end if;
  return private.hangout_requests_of(h);
end;
$$;
