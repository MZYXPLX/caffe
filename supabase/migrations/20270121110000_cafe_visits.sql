-- A café's visits in the last 30 days, and "busy" and "popular" from the same visits.
--
--   1. private.cafe_visits: what a visit is, in one place.
--   2. explore_cafes: visits_30_days, and busy and popular from those visits. It can also be asked for some cafés only.
--   3. cafe_page asks for its one café. explore_map gives the new field by itself.

-- ---------------------------------------------------------------------------
-- 1. What counts as a visit to a café, for everything people see.
-- ---------------------------------------------------------------------------
-- With a punch card: an order where the barista gave punches, one visit however many drinks, not undone, and none
-- from before the café got its card.
--
-- **Check-ins go here** (piece 3a): `union all` those at a café without a card. Nothing below needs to change.
create view private.cafe_visits as
  select v.cafe_id, v.created_at as at
    from public.cafes c
    join public.visits v on v.cafe_id = c.id and v.created_at >= c.card_since
   where c.has_card and v.drinks > 0 and v.undone_at is null;
revoke all on table private.cafe_visits from public, anon, authenticated;

-- Holds all the view reads, so 30 days of visits are counted without opening one.
create index visits_counted_idx on public.visits (cafe_id, created_at) where drinks > 0 and undone_at is null;

-- ---------------------------------------------------------------------------
-- 2. As in 20270119110000, with one more column at the end and one more argument: p_ids, only these cafés of the
--    city. A call without it gives what it gave.
-- ---------------------------------------------------------------------------
drop function public.explore_cafes(text, text);
create function public.explore_cafes(p_city text default 'Lahore', p_area text default null, p_ids uuid[] default null)
returns table (
  id uuid,
  name text,
  short_name text,
  -- Null for a café without a brand; it has no card then either.
  brand_id uuid,
  brand_name text,
  area text,
  city text,
  lat double precision,
  lon double precision,
  building public.cafe_building,
  paint public.cafe_paint,
  -- As in cafes.hours: Lahore time, a close at or before the open is after midnight. The general hours for a
  -- café whose own are not known: see hours_confirmed.
  hours jsonb,
  -- Of the caller's card once it has a punch; otherwise of a new card. Null without a card here.
  slots smallint,
  -- On the caller's card for the brand; null when they hold none.
  punches integer,
  -- The caller has a reward they can use here (any café of the brand, D48).
  reward_ready boolean,
  -- Visits as private.cafe_visits has them.
  check_ins_last_hour integer,
  -- Its place in its area by visits in the last 30 days, 1 first; null with none.
  popular_place integer,
  cafes_in_area integer,
  -- In the top 3 of an area with 10 or more cafés, with a card or without.
  is_popular boolean,
  -- Whole days since the café has its card; null without one.
  days_since_joined integer,
  -- In the first 30 days of its card.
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
  events jsonb,
  has_card boolean,
  -- False: hours are the general ones, shown as "Not confirmed".
  hours_confirmed boolean,
  -- For everybody to see, and null below 10: the number itself stays here.
  visits_30_days integer
)
language sql
stable
security definer
set search_path = ''
-- With thousands of cafés the plan looks dear enough to be compiled, which takes longer than running it.
set jit = off
as $$
  -- Once for the whole answer: asked at every café, whether the person is verified would take longer than all the rest.
  with moment as materialized (
    select m.today, m.today at time zone 'Asia/Karachi' as day_starts,
           private.is_verified((select auth.uid())) as verified
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
  ), live as materialized (
    select c.* from public.cafes c
     where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
       -- The places in an area need every café there.
       and (p_ids is null or c.area in (select w.area from public.cafes w where w.id = any (p_ids)))
  ), visited as (
    -- All at once, not café by café: most of thousands of cafés have no visit at all.
    select v.cafe_id, (count(*) filter (where v.at > now() - interval '1 hour'))::integer as last_hour, count(*)::integer as last_30_days
      from private.cafe_visits v
     where v.at > now() - interval '30 days' and v.cafe_id in (select l.id from live l)
     group by v.cafe_id
  ), counted as (
    select l.*, coalesce(v.last_hour, 0) as last_hour, coalesce(v.last_30_days, 0) as last_30_days,
           count(*) over (partition by l.area)::integer as in_area,
           row_number() over (partition by l.area order by coalesce(v.last_30_days, 0) desc, l.id)::integer as place
      from live l left join visited v on v.cafe_id = l.id
  )
  select c.id, c.name, coalesce(c.short_name, c.name), b.id, b.name, c.area, c.city,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry),
         c.building, c.paint, case when h.known then c.hours else (select g.hours from private.general_hours g) end,
         case when c.has_card then coalesce(k.slots, b.card_slots) end,
         k.punches,
         c.has_card and exists (
           select 1 from public.rewards r
            where r.user_id = (select auth.uid()) and r.brand_id = b.id
              and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
         ),
         c.last_hour,
         case when c.last_30_days > 0 then c.place end,
         c.in_area,
         c.last_30_days > 0 and c.place <= 3 and c.in_area >= 10,
         case when c.has_card then greatest(floor(extract(epoch from now() - c.card_since) / 86400), 0)::integer end,
         c.has_card and c.card_since > now() - interval '30 days',
         null::numeric, 0, null::integer, null::integer,
         coalesce(e.events, '[]'::jsonb),
         c.has_card, h.known,
         case when c.last_30_days >= 10 then c.last_30_days end
    from counted c
    cross join moment m
    -- Known: at least one day has a time. The admin saves a form left empty as seven empty days.
    cross join lateral (select jsonb_path_exists(c.hours, '$.*[*]') as known) h
    left join public.brands b on b.id = c.brand_id
    left join public.cards k on c.has_card and k.brand_id = b.id and k.user_id = (select auth.uid())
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
   where p_ids is null or c.id in (select w.id from unnest(p_ids) w(id))
   order by c.name, c.id
$$;
revoke all on function public.explore_cafes(text, text, uuid[]) from public;
grant execute on function public.explore_cafes(text, text, uuid[]) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. As before, for the one café.
-- ---------------------------------------------------------------------------
create or replace function public.cafe_page(p_cafe_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cafe', to_jsonb(e),
    'details', jsonb_build_object(
      'description', c.description,
      'address', c.address,
      'phone', c.phone,
      'photos', c.photos,
      'reward_text', case when c.has_card then b.reward_text end
    ))
    from public.cafes c
    left join public.brands b on b.id = c.brand_id
    join lateral public.explore_cafes(c.city, c.area, array[c.id]) e on e.id = c.id
   where c.id = p_cafe_id and c.status = 'live'
$$;
