-- The events of the Communities tab and where the communities meet, faster (docs/LOAD.md). Every answer stays the same.
--
-- Both are read each time the app opens, and both asked for every event who the person is: not deleted, not banned,
-- verified, a woman, a host, on the café's staff. community_events asked seven times for each event. Now that is asked
-- once for an answer, the way the hangouts do it (20270219100000_load_hangouts.sql):
--
--   private.event_viewer_of(user)             who looks: everything about them that decides what they see of an event
--   private.audience_access_of(viewer, e)     what audience_access said. audience_access(user, e) asks this one
--   private.event_item_of(viewer, e, access)  what event_item said. event_item(user, e, access) asks this one
--
-- docs/contracts/events-access.md, tests 104 to 109, 185 and 315.

create type private.event_viewer as (
  id uuid,
  verified boolean,
  woman boolean,
  -- The communities they run, and the cafés with a card whose staff they are.
  runs uuid[],
  works uuid[]);

create function private.event_viewer_of(p_user uuid)
returns private.event_viewer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v private.event_viewer;
begin
  v.id := p_user;
  v.verified := private.is_verified(p_user);
  v.woman := v.verified and private.is_verified_woman(p_user);
  v.runs := array(select r.community_id from public.community_roles r where r.user_id = p_user);
  v.works := array(select s.cafe_id from public.cafe_staff s join public.cafes c on c.id = s.cafe_id and c.has_card
                    where s.user_id = p_user and s.removed_at is null);
  return v;
end;
$$;

-- It reads nothing: who looks and the event say it all.
create function private.audience_access_of(v private.event_viewer, p_event public.events)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return case
    when p_event.audience = 'women' and not (v.woman or p_event.community_id = any (v.runs) or p_event.cafe_id = any (v.works)) then 'none'
    when v.verified or p_event.cafe_id = any (v.works) then 'full'
    else 'locked'
  end;
end;
$$;

create or replace function private.audience_access(p_user uuid, p_event public.events)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.audience_access_of(private.event_viewer_of(p_user), p_event);
end;
$$;

-- The places left where it is known how many are going.
create function private.places_left_of(p_event public.events, p_going integer)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return greatest(
    p_event.capacity - p_going - (
      select count(*)::integer from public.event_attendance a
       where a.event_id = p_event.id
         and not exists (
           select 1 from public.event_rsvps r
            where r.event_id = a.event_id and r.user_id = a.user_id and r.status = 'going'
         )
         -- A host recorded at their own event takes nobody's place.
         and not exists (select 1 from public.community_roles h where h.community_id = p_event.community_id and h.user_id = a.user_id)
    ) - (
      select count(*)::integer from private.payments p
       where p.event_id = p_event.id and p.place = 'held' and (p.until is null or p.until > now())
         -- Somebody who came is counted above.
         and not exists (select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id)
    ), 0);
end;
$$;

create or replace function public.places_left(public.events)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.places_left_of($1, public.going_count($1));
end;
$$;

-- A ticket is for who may come and does not run the event, so that is looked at before their place.
create function private.has_ticket_of(v private.event_viewer, p_event public.events)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status public.rsvp_status;
begin
  if p_event.status <> 'confirmed' or p_event.ends_at <= now() or p_event.community_id = any (v.runs)
     or not (case p_event.audience when 'women' then v.woman else v.verified end) then
    return false;
  end if;
  select r.status into v_status from public.event_rsvps r where r.event_id = p_event.id and r.user_id = v.id;
  return coalesce(v_status = 'going' or (v_status = 'held' and private.place_is_due(p_event, v.id)), false)
     and not exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = v.id);
end;
$$;

create or replace function private.has_ticket(p_event public.events, p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.has_ticket_of(private.event_viewer_of(p_user), p_event);
end;
$$;

create function private.event_item_of(v private.event_viewer, p_event public.events, p_access text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_full constant boolean := p_access is not distinct from 'full';
  v_going integer;
begin
  if v_full then
    v_going := public.going_count(p_event);
  end if;
  return (
    select jsonb_build_object(
             'id', p_event.id,
             'title', case when v_full then p_event.title else private.shown_title(p_event, p_access) end,
             'verify', not v_full,
             'status', private.shown_state(p_event, p_access),
             'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind, 'mark', m.mark),
             'day', private.lahore_date(p_event.starts_at),
             'area', case when v_full then c.area else private.shown_area(p_event, p_access) end,
             'mine', private.shown_place(p_event, v.id, p_access))
           || case when v_full then jsonb_build_object(
             'starts_at', p_event.starts_at,
             'ends_at', p_event.ends_at,
             'cafe', jsonb_build_object('id', c.id, 'brand_id', c.brand_id, 'name', c.name,
               'short_name', coalesce(c.short_name, c.name), 'area', c.area, 'city', c.city,
               'building', c.building, 'paint', c.paint, 'has_card', c.has_card),
             'going', v_going,
             'capacity', p_event.capacity,
             'places_left', private.places_left_of(p_event, v_going),
             'audience', p_event.audience,
             'approval', p_event.approval,
             'perk', public.perk(p_event),
             'walk_ins', p_event.walk_ins,
             'walk_in_open', p_event.walk_ins and private.walk_in_open(p_event),
             'ticket', private.has_ticket_of(v, p_event),
             'in', exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = v.id),
             -- The host café's staff see an event before they are verified, and then without its price.
             'price', case when v.verified or p_event.community_id = any (v.runs) then private.price_of(p_event) end,
             'payment', private.payment_short(p_event.id, v.id)) else '{}'::jsonb end
      from public.communities m
      join public.cafes c on c.id = p_event.cafe_id
     where m.id = p_event.community_id);
end;
$$;

create or replace function private.event_item(p_event public.events, p_user uuid, p_access text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.event_item_of(private.event_viewer_of(p_user), p_event, p_access);
end;
$$;

create or replace function public.community_events(p_community_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v constant private.event_viewer := private.event_viewer_of((select auth.uid()));
  v_today constant timestamptz := private.lahore_midnight();
begin
  return (
    -- Kept as rows, so that what a person may see of an event is worked out once.
    with near as materialized (
      select e as event, m.name, private.audience_access_of(v, e) as access
        from public.events e
        join public.communities m on m.id = e.community_id and m.hidden_at is null
       where e.status = 'confirmed' and e.ends_at > v_today and not e.withdrawn
         and (p_community_id is null or e.community_id = p_community_id)
    )
    select coalesce(jsonb_agg(private.event_item_of(v, n.event, n.access)
             order by private.lahore_date((n.event).starts_at), case when n.access = 'full' then (n.event).starts_at end, n.name, (n.event).id), '[]'::jsonb)
      from near n
     where n.access <> 'none' and not private.event_over(n.event, n.access));
end;
$$;

create or replace function private.meeting_cafes(p_user uuid, p_community_id uuid default null)
returns table (community_id uuid, cafe_id uuid, place integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v constant private.event_viewer := private.event_viewer_of(p_user);
begin
  -- Nobody else sees any event in full.
  if not (v.verified or cardinality(v.works) > 0) then
    return;
  end if;
  return query
    select e.community_id, e.cafe_id,
           row_number() over (partition by e.community_id order by count(*) desc, max(e.starts_at) desc, e.cafe_id)::integer
      from public.events e
      join public.cafes c on c.id = e.cafe_id and c.status = 'live'
      join public.communities m on m.id = e.community_id and m.hidden_at is null
     where e.status = 'confirmed' and e.ends_at > now() - interval '90 days' and not e.withdrawn
       and (p_community_id is null or e.community_id = p_community_id)
       and private.audience_access_of(v, e) = 'full'
     group by e.community_id, e.cafe_id;
end;
$$;

revoke all on function
  private.event_viewer_of(uuid),
  private.audience_access_of(private.event_viewer, public.events),
  private.places_left_of(public.events, integer),
  private.has_ticket_of(private.event_viewer, public.events),
  private.event_item_of(private.event_viewer, public.events, text)
from public, anon, authenticated;
