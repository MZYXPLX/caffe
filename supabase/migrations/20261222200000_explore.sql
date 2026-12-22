-- C2: what Explore, search and the café page read. A building and a paint for every café, the few
-- other facts those screens show, and three functions that answer for the caller:
--   explore_cafes  the map and the ranked lists, one row per partner café
--   search_cafes   cafés and neighbourhoods by name
--   cafe_page      one café
--
-- Not here yet: reviews, scores and ranks (their fields are null or 0 until C3), challenges, and
-- an owner changing their café's building and paint.

-- ---------------------------------------------------------------------------
-- cafes: how it looks (D65) and what its page says.
-- ---------------------------------------------------------------------------
-- The names are the app's own (app/src/lib/cafeIcon, app/src/theme/colors.ts).
create type public.cafe_building as enum (
  'cornerShop', 'kiosk', 'cottage', 'pavementCafe', 'gardenCafe', 'roofTerrace', 'roundCafe', 'coffeeVan'
);
create type public.cafe_paint as enum ('brick', 'mustard', 'olive', 'bottle', 'denim', 'cream');

alter table public.cafes
  add column building public.cafe_building not null default 'cornerShop',
  add column paint public.cafe_paint not null default 'brick',
  -- When building or paint last changed; null while they are as first added.
  add column look_changed_at timestamptz,
  -- When it first became a partner café people can see. "New" is the first 30 days from here, so
  -- time spent as a draft does not count.
  add column live_at timestamptz,
  -- The name its card and long labels go by, for example Grove. Null: its full name.
  add column short_name text check (char_length(btrim(short_name)) between 1 and 40),
  add column description text check (char_length(btrim(description)) between 1 and 400),
  -- The café's public number, for Call.
  add column phone text check (phone ~ '^\+92[0-9]{9,10}$');

update public.cafes set live_at = created_at where status = 'live';

create function private.cafes_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'live' then
      new.live_at := coalesce(new.live_at, new.created_at);
    end if;
    return new;
  end if;
  if new.status = 'live' then
    new.live_at := coalesce(new.live_at, now());
  end if;
  if (new.building, new.paint) is distinct from (old.building, old.paint) then
    new.look_changed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.cafes_stamp() from public, anon, authenticated;

create trigger cafes_stamp
  before insert or update on public.cafes
  for each row execute function private.cafes_stamp();

-- ---------------------------------------------------------------------------
-- explore_cafes: every partner café in a city, or in one of its areas, with what it means to the
-- caller. security definer, because the check-in counts are over visits the caller may not read:
-- it gives numbers and never who, and of the caller's own card and rewards only. Being definer it
-- skips the row rules, so it keeps to live cafés and confirmed events itself.
--
-- Signed-out people may call it, as they may read live cafés: they have no card and get no
-- events, since nobody signed out reads communities or events.
--
-- Check-ins are visits that were not undone. The month and the day are Lahore's.
-- ---------------------------------------------------------------------------
create function public.explore_cafes(p_city text default 'Lahore', p_area text default null)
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
  -- Confirmed events not over yet that start within 7 days, today included, soonest first:
  -- id, starts_at, ends_at, day (0 today), going, capacity, community {id, name, kind, mark}.
  events jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with moment as (
    select m.today, m.today at time zone 'Asia/Karachi' as day_starts,
           date_trunc('month', m.today) at time zone 'Asia/Karachi' as month_starts
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
  ), counted as (
    select c.*, n.last_hour, n.this_month,
           count(*) over (partition by c.area)::integer as in_area,
           row_number() over (partition by c.area order by n.this_month desc, c.id)::integer as place
      from public.cafes c
      cross join moment m
      cross join lateral (
        select count(*) filter (where v.created_at > now() - interval '1 hour')::integer as last_hour,
               count(*) filter (where v.created_at >= m.month_starts)::integer as this_month
          from public.visits v
         where v.cafe_id = c.id
           and v.created_at >= least(m.month_starts, now() - interval '1 hour')
           and v.undone_at is null
      ) n
     where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
  )
  select c.id, c.name, coalesce(c.short_name, c.name), b.id, b.name, c.area, c.city,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry),
         c.building, c.paint, c.hours, b.card_slots,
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
               'starts_at', ev.starts_at,
               'ends_at', ev.ends_at,
               -- One that began last night and is still on belongs to today.
               'day', greatest((ev.starts_at at time zone 'Asia/Karachi')::date - m.today::date, 0),
               'going', public.going_count(ev),
               'capacity', ev.capacity,
               'community', jsonb_build_object(
                 'id', co.id, 'name', co.name, 'kind', co.kind, 'mark', co.mark)
             ) order by ev.starts_at, ev.id) as events
        from public.events ev
        join public.communities co on co.id = ev.community_id
       where (select auth.uid()) is not null
         and ev.cafe_id = c.id
         and ev.status = 'confirmed'
         and ev.ends_at > now()
         and ev.starts_at < m.day_starts + interval '7 days'
    ) e on true
   order by c.name, c.id
$$;

-- ---------------------------------------------------------------------------
-- Matching names, as the app's lib/search does: every word of the search starts a word of the
-- name, whatever the case or accents, and Gulberg III is also Gulberg 3.
-- ---------------------------------------------------------------------------
create function private.search_words(p_text text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_to_array(nullif(btrim(regexp_replace(
    lower(regexp_replace(normalize(left(p_text, 200), NFD), '[\u0300-\u036f]', '', 'g')),
    '[^a-z0-9]+', ' ', 'g')), ''), ' '), '{}')
$$;

create function private.name_matches(p_name text, p_words text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_words) > 0 and not exists (
    select 1 from unnest(p_words) p(part)
     where not exists (
       select 1 from unnest(private.search_words(p_name)) w(word)
        where starts_with(w.word, p.part)
           or starts_with(array_position(
                array['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], w.word)::text, p.part)
     )
  )
$$;

revoke all on function private.search_words(text) from public, anon, authenticated;
revoke all on function private.name_matches(text, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- search_cafes: the shape of the app's CafeSearch. Cafés are rows of explore_cafes.
--   city            {name, cafes} when the search is empty or names the city, else null
--   neighbourhoods  [{name, cafes}] that match, the most cafés first; all when empty
--   in_area         {area, cafes} for the first of them, or null; null when empty
--   named           cafés that match by name or short name, leaving out those in in_area
-- ---------------------------------------------------------------------------
create function public.search_cafes(p_query text, p_city text default 'Lahore')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with asked as (
    select private.search_words(p_query) as words
  ), cafes as materialized (
    select * from public.explore_cafes(p_city)
  ), hoods as (
    select c.area, count(*)::integer as cafes,
           row_number() over (order by count(*) desc, c.area) as place
      from cafes c cross join asked a
     where cardinality(a.words) = 0 or private.name_matches(c.area, a.words)
     group by c.area
  ), first_hood as (
    select h.area from hoods h cross join asked a where h.place = 1 and cardinality(a.words) > 0
  )
  select jsonb_build_object(
    'query', p_query,
    'city', case when cardinality(a.words) = 0 or private.name_matches(p_city, a.words)
      then jsonb_build_object('name', p_city, 'cafes', (select count(*) from cafes)) end,
    'neighbourhoods', coalesce((
      select jsonb_agg(jsonb_build_object('name', h.area, 'cafes', h.cafes) order by h.place)
        from hoods h), '[]'::jsonb),
    'in_area', (
      select jsonb_build_object('area', f.area, 'cafes', (
        select jsonb_agg(to_jsonb(c) order by c.rank_in_area nulls last, c.reviews desc, c.name, c.id)
          from cafes c where c.area = f.area))
        from first_hood f),
    'named', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.rank_in_city nulls last, c.reviews desc, c.name, c.id)
        from cafes c
       where not exists (select 1 from first_hood f where f.area = c.area)
         and (private.name_matches(c.name, a.words) or private.name_matches(c.short_name, a.words))
      ), '[]'::jsonb)
  )
  from asked a
$$;

-- ---------------------------------------------------------------------------
-- cafe_page: {cafe, details}. cafe is its row of explore_cafes, so the page and the map always
-- agree; details is what only the page shows. Null for a café that is not live.
-- ---------------------------------------------------------------------------
create function public.cafe_page(p_cafe_id uuid)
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
      'reward_text', b.reward_text
    ))
    from public.cafes c
    join public.brands b on b.id = c.brand_id
    join lateral public.explore_cafes(c.city, c.area) e on e.id = c.id
   where c.id = p_cafe_id and c.status = 'live'
$$;

revoke all on function public.explore_cafes(text, text) from public;
revoke all on function public.search_cafes(text, text) from public;
revoke all on function public.cafe_page(uuid) from public;
grant execute on function public.explore_cafes(text, text) to anon, authenticated, service_role;
grant execute on function public.search_cafes(text, text) to anon, authenticated, service_role;
grant execute on function public.cafe_page(uuid) to anon, authenticated, service_role;
