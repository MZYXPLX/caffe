-- Hangouts, second part: what the app reads (docs/contracts/hangouts.md).
--
--   my_hangouts        21.1 and 21.2
--   hangout_page       21.6, 21.9 and 21.10
--   hangout_requests   21.11 to 21.13, for the starter
--
-- One shape for a hangout, private.hangout_item. The place is not in it: only private.hangout_page_of adds
-- it, from private.hangout_place.

-- As private.person_tag, with what a row about a person needs. Null for somebody who left. The paths of the
-- two pictures only for a viewer who may open the page.
create function private.hangout_person(p_viewer uuid, p_person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.person_tag(p_viewer, p_person) || jsonb_build_object(
           'picture', case when private.may_open_page(p_viewer, p_person) then private.profile_picture(p_viewer, p_person) end,
           'since', private.season_month(u.created_at),
           'communities', (
             select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind) order by c.name, c.id), '[]'::jsonb)
               from private.person_communities(p_person) c where u.show_name))
    from public.users u where u.id = p_person
$$;

-- A hangout as this person sees it, or null when it is not available to them.
create function private.hangout_item(p_viewer uuid, h private.hangouts)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_access constant text := private.hangout_access(p_viewer, h);
  v_status constant text := private.hangout_status(h);
  v_state constant text := private.hangout_state_of(p_viewer, h.id);
  v_in constant boolean := v_access in ('starter', 'going');
  v_going constant integer := private.hangout_going(h.id);
  v_mine text := 'none';
  v_button text;
  v_item jsonb;
begin
  if v_access = 'none' then
    return null;
  end if;

  if v_in then
    v_mine := v_access;
  elsif v_access = 'open' and v_state = 'asked' and v_status = 'coming' then
    v_mine := 'asked';
  elsif v_access = 'open' and v_state in ('declined', 'removed') then
    v_mine := 'declined';
  end if;

  if v_access <> 'starter' then
    v_button := case
      when v_status = 'cancelled' then 'cancelled'
      when v_access = 'going' and v_status = 'on' then 'youAreGoing'
      when v_status <> 'coming' then 'over'
      when v_access = 'locked' then 'verify'
      when v_mine = 'going' then 'youAreGoing'
      when v_mine = 'asked' then 'requestSent'
      when v_mine = 'declined' then null
      when v_going >= h.people then 'full'
      else 'ask' end;
  end if;

  v_item := jsonb_build_object('id', h.id, 'title', h.title, 'verify', v_access = 'locked', 'status', v_status,
    'day', private.lahore_date(h.starts_at), 'area', h.area, 'city', h.city,
    'mine', jsonb_build_object('status', v_mine),
    'button', case when v_button is not null then jsonb_build_object('kind', v_button) end);
  if v_access = 'locked' then
    return v_item;
  end if;

  return v_item || jsonb_build_object(
      'starts_at', h.starts_at, 'women_only', h.women_only, 'people', h.people, 'going', v_going,
      'places_left', greatest(0, h.people - v_going),
      -- Once it began or was cancelled, who it was is for those who were in it.
      'starter', case when v_in or v_status = 'coming' then private.hangout_person(p_viewer, h.starter_id) end)
    || case when v_access = 'starter'
         then jsonb_build_object('waiting', (select count(*) from private.hangout_waiting(h))) else '{}'::jsonb end;
end;
$$;

create function private.hangout_page_of(p_viewer uuid, p_hangout_id uuid)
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
         and (v_access in ('starter', 'going') or private.hangout_status(h) = 'coming')
         -- The starter needs everybody here, to be able to remove them.
         and (v_access = 'starter' or not private.kept_apart(p_viewer, g.user_id))),
    'place', private.hangout_place(p_viewer, h),
    'chat_id', (
      select c.id from private.chats c
       where c.hangout_id = h.id and v_access in ('starter', 'going')
         and exists (select 1 from private.chats_of(p_viewer, c.id))));
end;
$$;

-- The caller has checked that this is the starter.
create function private.hangout_requests_of(h private.hangouts)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', h.id, 'title', h.title, 'status', private.hangout_status(h), 'people', h.people,
    'going', private.hangout_going(h.id), 'full', private.hangout_going(h.id) >= h.people,
    'waiting', (
      select coalesce(jsonb_agg(private.hangout_person(h.starter_id, w.user_id) || jsonb_build_object('asked_at', w.asked_at)
                                order by w.asked_at, w.id), '[]'::jsonb)
        from private.hangout_waiting(h) w),
    'guests', (
      select coalesce(jsonb_agg(private.hangout_person(h.starter_id, g.user_id) || jsonb_build_object('accepted_at', g.accepted_at)
                                order by g.accepted_at, g.asked_at, g.id), '[]'::jsonb)
        from private.hangout_people g
       where g.hangout_id = h.id and g.state = 'accepted' and g.user_id is not null))
$$;

-- ---------------------------------------------------------------------------
-- For the app
-- ---------------------------------------------------------------------------

create function public.my_hangouts()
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
    return jsonb_build_object('access', 'suspended', 'own', null, 'yours', '[]'::jsonb, 'open', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'access', case when private.is_verified(v_user) then 'ok' else 'verify' end,
    'own', (select h.id from private.hangouts h
             where h.starter_id = v_user and private.hangout_status(h) = 'coming' order by h.starts_at, h.id limit 1),
    'yours', (
      select coalesce(jsonb_agg(private.hangout_item(v_user, h) order by h.starts_at, h.id), '[]'::jsonb)
        from private.hangouts_with(v_user) w(id)
        join private.hangouts h on h.id = w.id
       where (private.hangout_status(h) in ('coming', 'on') and private.hangout_access(v_user, h) in ('starter', 'going'))
          or (private.hangout_status(h) = 'coming' and private.hangout_state_of(v_user, h.id) = 'asked'
              and private.hangout_access(v_user, h) = 'open')),
    'open', (
      select coalesce(jsonb_agg(o.item order by o.starts_at, o.id), '[]'::jsonb)
        from (
          select h.id, h.starts_at, private.hangout_item(v_user, h) as item
            from private.hangouts h
           where h.cancelled_at is null and h.starts_at > now()
             and private.hangout_access(v_user, h) in ('open', 'locked')
             and coalesce(private.hangout_state_of(v_user, h.id), 'none') not in ('asked', 'accepted', 'declined', 'removed')
             and private.hangout_going(h.id) < h.people
           order by h.starts_at, h.id
           limit c_max) o));
end;
$$;

create function public.hangout_page(p_hangout_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.hangout_page_of(private.chat_me(), p_hangout_id);
end;
$$;

create function public.hangout_requests(p_hangout_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id and x.starter_id = v_user;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout of yours');
  end if;
  return private.hangout_requests_of(h);
end;
$$;

-- ---------------------------------------------------------------------------
-- The data export (7.3), for public.my_data, which is another job's. Their own hangouts whole; of other
-- people's hangouts only their own part, without a title and without a place.
-- ---------------------------------------------------------------------------
create function private.my_hangouts_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'started', (
      select coalesce(jsonb_agg(jsonb_build_object('title', h.title, 'starts_at', h.starts_at, 'people', h.people,
               'women_only', h.women_only, 'area', h.area, 'city', h.city, 'place', coalesce(p.name, c.name),
               'lat', p.lat, 'lon', p.lon, 'created_at', h.created_at, 'cancelled_at', h.cancelled_at)
               order by h.created_at, h.id), '[]'::jsonb)
        from private.hangouts h
        left join private.hangout_places p on p.hangout_id = h.id
        left join public.cafes c on c.id = p.cafe_id
       where h.starter_id = p_user),
    'asked', (
      select coalesce(jsonb_agg(jsonb_build_object('day', private.lahore_date(h.starts_at), 'area', h.area, 'city', h.city,
               'state', case q.state when 'removed' then 'declined' else q.state end,
               'asked_at', q.asked_at, 'accepted_at', q.accepted_at, 'ended_at', q.ended_at)
               order by q.asked_at, q.id), '[]'::jsonb)
        from private.hangout_people q join private.hangouts h on h.id = q.hangout_id
       where q.user_id = p_user))
$$;

revoke all on function
  private.hangout_person(uuid, uuid), private.hangout_item(uuid, private.hangouts), private.hangout_page_of(uuid, uuid),
  private.hangout_requests_of(private.hangouts), private.my_hangouts_data(uuid)
  from public, anon, authenticated;
revoke all on function public.my_hangouts(), public.hangout_page(uuid), public.hangout_requests(uuid)
  from public, anon, authenticated;
grant execute on function public.my_hangouts(), public.hangout_page(uuid), public.hangout_requests(uuid)
  to authenticated, service_role;
