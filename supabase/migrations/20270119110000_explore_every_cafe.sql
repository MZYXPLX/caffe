-- The map with every café in the city on it, with or without a card (20270119100000).
--
--   1. The hours shown for cafés whose hours we do not know, in one place.
--   2. explore_cafes and cafe_page answer for a café without a card or a brand, and say which hours are known.
--   3. explore_map: the same cafés as one value, because a list of rows stops at 1,000.

-- ---------------------------------------------------------------------------
-- 1. General hours. One row, for the whole city. The team changes it for Ramadan, and every café whose hours
--    are not known follows at once.
-- ---------------------------------------------------------------------------
-- A whole week as in cafes.hours: every day there, each a list of ["12:00", "00:00"].
create function private.week_ok(p_hours jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_hours) = 'object' then
    (select count(*) = 7 and bool_and(d.key in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun') and d.value::text ~
       '^\[(\["([01][0-9]|2[0-3]):[0-5][0-9]", "([01][0-9]|2[0-3]):[0-5][0-9]"\](, (?=\[))?)*\]$')
       from jsonb_each(p_hours) d)
  else false end
$$;

create table private.general_hours (
  one boolean primary key default true check (one),
  hours jsonb not null check (private.week_ok(hours)),
  changed_at timestamptz not null default now()
);
alter table private.general_hours enable row level security;
revoke all on table private.general_hours from public, anon, authenticated;

-- 12 pm to 12 am, every day.
insert into private.general_hours (hours)
select jsonb_object_agg(d, '[["12:00", "00:00"]]'::jsonb) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d;

-- For the team's admin: the hours and when they were last changed.
create function public.team_general_hours()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (select jsonb_build_object('hours', g.hours, 'changed_at', g.changed_at) from private.general_hours g);
end;
$$;

create function public.team_set_general_hours(p_hours jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  if not private.week_ok(p_hours) then
    perform private.refuse_event('22023', 'hours', 'every day of the week needs its hours, such as [["12:00", "00:00"]]');
  end if;
  update private.general_hours g set hours = p_hours, changed_at = now() where g.one;
end;
$$;

revoke all on function private.week_ok(jsonb), public.team_general_hours(), public.team_set_general_hours(jsonb)
  from public, anon, authenticated;
grant execute on function public.team_general_hours(), public.team_set_general_hours(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. The cafés people can see. The same function with two more columns at the end; a table function has to be
--    dropped for that. Nothing it gave is gone.
-- ---------------------------------------------------------------------------
drop function public.explore_cafes(text, text);
create function public.explore_cafes(p_city text default 'Lahore', p_area text default null)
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
  check_ins_last_hour integer,
  -- Its place in its area by check-ins this month, 1 first; null with none this month.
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
  hours_confirmed boolean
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
         c.building, c.paint, case when h.known then c.hours else (select g.hours from private.general_hours g) end,
         case when c.has_card then coalesce(k.slots, b.card_slots) end,
         k.punches,
         c.has_card and exists (
           select 1 from public.rewards r
            where r.user_id = (select auth.uid()) and r.brand_id = b.id
              and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
         ),
         c.last_hour,
         case when c.this_month > 0 then c.place end,
         c.in_area,
         c.this_month > 0 and c.place <= 3 and c.in_area >= 10,
         case when c.has_card then greatest(floor(extract(epoch from now() - c.card_since) / 86400), 0)::integer end,
         c.has_card and c.card_since > now() - interval '30 days',
         null::numeric, 0, null::integer, null::integer,
         coalesce(e.events, '[]'::jsonb),
         c.has_card, h.known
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
   order by c.name, c.id
$$;
revoke all on function public.explore_cafes(text, text) from public;
grant execute on function public.explore_cafes(text, text) to anon, authenticated, service_role;

-- As before. The reward is the card's, so a café without a card has none.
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
    join lateral public.explore_cafes(c.city, c.area) e on e.id = c.id
   where c.id = p_cafe_id and c.status = 'live'
$$;

-- ---------------------------------------------------------------------------
-- 3. The rows of explore_cafes as one list, in the same order: by name, then by id. Rows are cut off at 1,000
--    (max_rows in supabase/config.toml), one value is not. explore_cafes stays for apps that were installed before.
-- ---------------------------------------------------------------------------
create function public.explore_map(p_city text default 'Lahore', p_area text default null)
returns json
language sql
stable
set search_path = ''
as $$
  select coalesce(json_agg(e order by e.name, e.id), '[]'::json) from public.explore_cafes(p_city, p_area) e
$$;
revoke all on function public.explore_map(text, text) from public;
grant execute on function public.explore_map(text, text) to anon, authenticated, service_role;
