-- C1c: a history in the sample world for an account that already exists (D105), so that a person who
-- signs in on a test build finds a wallet, XP and communities. private.sample_adopt writes it,
-- private.sample_unadopt takes it away, and so does private.sample_unload. See "Giving a test
-- account a history" in supabase/README.md.
--
-- Every visit goes through private.sample_visit, so punches, rewards, XP and totals follow the
-- same rules as a scan at the counter. The person's users row is never touched. Test databases
-- only, and no app role can call any of it.

-- One row per account with a history, and what was written for it.
create table private.sample_adoptions (
  user_id uuid primary key references public.users (id) on delete cascade,
  seed integer not null,
  visits uuid[] not null,
  communities uuid[] not null,
  events uuid[] not null,
  created_at timestamptz not null default now()
);

alter table private.sample_adoptions enable row level security;
revoke all on table private.sample_adoptions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Taking a history away. It happens in a trigger on the row above for two reasons: the ledgers let
-- a row go only from inside a trigger (private.ledger_append_only), and that guard stays as it is;
-- and every way of removing the row then cleans up the same way.
-- What the person did themselves stays. Cards and season totals are added up again from what is
-- left; a card that real drinks filled on top of sample ones starts again from 0.
-- ---------------------------------------------------------------------------
create or replace function private.sample_adoption_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brands uuid[];
  v_seasons uuid[];
begin
  -- The whole account is going, and everything goes with it.
  if not exists (select 1 from public.users u where u.id = old.user_id) then
    return null;
  end if;

  select array_agg(distinct p.brand_id) into v_brands
    from public.punch_ledger p where p.visit_id = any (old.visits);
  select array_agg(distinct x.season_id) into v_seasons
    from public.xp_ledger x where x.visit_id = any (old.visits);

  delete from public.punch_ledger p where p.visit_id = any (old.visits);
  delete from public.xp_ledger x where x.visit_id = any (old.visits);
  delete from public.event_attendance a where a.visit_id = any (old.visits);
  delete from public.rewards w where w.visit_id = any (old.visits);
  delete from public.visits v where v.id = any (old.visits);
  delete from public.event_rsvps r where r.user_id = old.user_id and r.event_id = any (old.events);
  delete from public.community_members m where m.user_id = old.user_id and m.community_id = any (old.communities);

  delete from public.cards c
   where c.user_id = old.user_id and c.brand_id = any (v_brands)
     and not exists (select 1 from public.punch_ledger p where p.user_id = c.user_id and p.brand_id = c.brand_id);
  update public.cards c set punches = greatest(0, l.punches), updated_at = l.last_at
    from (select p.brand_id, sum(p.delta)::integer as punches, max(p.created_at) as last_at
            from public.punch_ledger p where p.user_id = old.user_id group by p.brand_id) l
   where c.user_id = old.user_id and c.brand_id = any (v_brands) and l.brand_id = c.brand_id;

  delete from public.season_totals t
   where t.user_id = old.user_id and t.season_id = any (v_seasons)
     and not exists (select 1 from public.xp_ledger x where x.user_id = t.user_id and x.season_id = t.season_id);
  update public.season_totals t set xp = greatest(0, l.xp), reached_at = coalesce(l.last_at, t.reached_at)
    from (select x.season_id, sum(x.delta)::integer as xp, max(x.created_at) filter (where x.delta > 0) as last_at
            from public.xp_ledger x where x.user_id = old.user_id group by x.season_id) l
   where t.user_id = old.user_id and t.season_id = any (v_seasons) and l.season_id = t.season_id;
  return null;
end;
$$;

create trigger sample_adoptions_removed
  after delete on private.sample_adoptions
  for each row execute function private.sample_adoption_removed();

-- private.sample_unload deletes the sample people from private.sample_rows before it looks at which
-- cafés, communities and events a real account still uses. The histories go at that moment, so
-- they never keep anything. A trigger, not a new copy of sample_unload, so that later versions of
-- that function need not know about this.
create or replace function private.sample_rows_unadopt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from private.sample_adoptions a where a.user_id is not null;
  return null;
end;
$$;

create trigger sample_rows_unadopt
  before delete on private.sample_rows
  for each statement execute function private.sample_rows_unadopt();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- The account with this number, written with or without its +.
create or replace function private.sample_account(p_phone text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid;
begin
  select u.id into v_user from public.users u
   where u.phone = '+' || regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if not found then
    raise exception 'no account has this phone number; sign in with it once first' using errcode = 'P0002';
  end if;
  return v_user;
end;
$$;

-- Sample cafés this person can have a past at: open every day, there for the whole six weeks, of a
-- brand they do not work for and have never visited.
create or replace function private.sample_adopt_cafes(p_user_id uuid)
returns setof public.cafes
language sql
stable
set search_path = ''
as $$
  select c.*
    from private.sample_rows s
    join public.cafes c on c.id = s.id
   where s.kind = 'cafe' and c.status = 'live' and c.created_at < now() - interval '43 days'
     and exists (select 1 from public.cafe_staff f join private.sample_rows x on x.kind = 'staff' and x.id = f.id
                  where f.cafe_id = c.id and f.role = 'barista' and f.removed_at is null)
     and not exists (select 1 from public.cafe_staff f join public.cafes o on o.id = f.cafe_id
                      where f.user_id = p_user_id and o.brand_id = c.brand_id)
     and not exists (select 1 from public.cards k where k.user_id = p_user_id and k.brand_id = c.brand_id)
     and not exists (select 1 from public.visits v join public.cafes o on o.id = v.cafe_id
                      where v.user_id = p_user_id and o.brand_id = c.brand_id)
     and not exists (
       select 1 from generate_series(0, 6) d
        cross join lateral (select private.sample_day_hours(c.hours, (now() at time zone 'Asia/Karachi')::date - d) as h) h
        where h.h is null or least(h.h[2], 1440) - h.h[1] < 60)
$$;

-- A day for each planned visit: the last p_new of them spread over the days of this season, the
-- others over the days before it. One visit a day at most.
create or replace function private.sample_adopt_days(
  p_cards integer[], p_drinks integer[], p_before date[], p_season date[], p_new integer
)
returns table (k integer, card integer, drinks integer, day date)
language sql
immutable
set search_path = ''
as $$
  select s.i::integer, s.card, s.drinks,
         case when s.i > t.old then p_season[ceil((s.i - t.old - 0.5) * cardinality(p_season) / p_new)::integer]
              else p_before[ceil((s.i - 0.5) * cardinality(p_before) / t.old)::integer] end
    from unnest(p_cards, p_drinks) with ordinality s(card, drinks, i)
    cross join (select cardinality(p_cards) - p_new as old) t
$$;

-- This season's board in a city: the person's place, and how many people are on it.
create or replace function private.sample_rank(p_user_id uuid, p_city text)
returns table (place integer, people integer)
language sql
stable
set search_path = ''
as $$
  select r.place::integer, r.people::integer
    from (select t.user_id, row_number() over (order by t.xp desc, t.reached_at, t.user_id) as place, count(*) over () as people
            from public.season_totals t
            join public.seasons s on s.id = t.season_id
            join public.users u on u.id = t.user_id
           where s.city = p_city and s.starts_at <= now() and s.ends_at > now() and t.xp > 0
             and (u.id = p_user_id or not u.hidden_from_boards)) r
   where r.user_id = p_user_id
$$;

-- ---------------------------------------------------------------------------
-- Six weeks of visits at six cafés of different brands, two communities, one event to come and one
-- attended. The cards, by their place in v_cafes:
--   1  filled once: a reward ready           2  two punches short of full
--   3  one punch, today or yesterday         4, 5  somewhere in between
--   6  in between too; the café that hosted the event they went to
-- How many of the visits fall in this season is chosen so that the person lands as near the middle
-- of the city's board as the visits allow; the counts say where that is.
-- ---------------------------------------------------------------------------
create or replace function private.sample_adopt(p_phone text, p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_today date := (now() at time zone c_tz)::date;
  v_month date := date_trunc('month', now() at time zone c_tz)::date;
  v_user uuid;
  v_past public.events;
  v_next public.events;
  v_host public.cafes;
  v_cafes uuid[];
  v_slots integer[];
  v_cards integer[] := '{}';
  v_drinks integer[] := '{}';
  v_card integer;
  v_left integer;
  v_cups integer;
  v_event_at timestamptz;
  v_event_day date;
  v_single_at timestamptz;
  v_hours integer[];
  v_minute integer;
  v_before date[];
  v_season date[];
  v_new integer;
  v_at timestamptz;
  v_cafe public.cafes;
  v_brand public.brands;
  v_staff uuid;
  v_visits uuid[] := '{}';
  v_place integer;
  v_people integer;
  r record;
begin
  perform private.sample_guard();
  if p_seed is null then
    raise exception 'give a seed number' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));
  if not exists (select 1 from private.sample_rows s where s.kind = 'user') then
    raise exception 'the sample world is not loaded' using errcode = '55000';
  end if;
  v_user := private.sample_account(p_phone);
  if exists (select 1 from private.sample_rows s where s.kind = 'user' and s.id = v_user) then
    raise exception 'this is one of the sample people' using errcode = '55000';
  end if;
  if exists (select 1 from private.sample_adoptions a where a.user_id = v_user) then
    raise exception 'this account already has a sample history; run private.sample_unadopt first' using errcode = '55000';
  end if;

  -- An event that is over, at a café that suits, and the next event of another community. Both with
  -- room, neither at a time the person has already said yes to.
  with free as (
    select e.*
      from public.events e
      join private.sample_rows x on x.kind = 'event' and x.id = e.id
      join private.sample_rows m on m.kind = 'community' and m.id = e.community_id
     where e.status = 'confirmed' and public.places_left(e) > 0
       and not exists (select 1 from public.community_roles o where o.community_id = e.community_id and o.user_id = v_user)
       and not exists (select 1 from public.community_members o where o.community_id = e.community_id and o.user_id = v_user)
       and not exists (
         select 1 from public.event_rsvps o join public.events b on b.id = o.event_id
          where o.user_id = v_user and (b.id = e.id or (o.status = 'going' and b.starts_at < e.ends_at and b.ends_at > e.starts_at)))
  )
  select p.id as past_id, n.id as next_id into r
    from free p
    join free n on n.community_id <> p.community_id and n.starts_at > now()
   where p.ends_at < now() and p.starts_at > now() - interval '40 days'
     and p.cafe_id in (select c.id from private.sample_adopt_cafes(v_user) c)
   order by (p.starts_at at time zone c_tz)::date >= v_today - 1, private.sample_rand(p_seed, 'adopt/past/' || p.id),
            private.sample_rand(p_seed, 'adopt/next/' || n.community_id), n.starts_at, n.id
   limit 1;
  if not found then
    raise exception 'no event that is over and no event to come suit this account; load the sample world again'
      using errcode = '55000';
  end if;
  perform 1 from public.events e where e.id in (r.past_id, r.next_id) order by e.id for update;
  select e.* into v_past from public.events e where e.id = r.past_id;
  select e.* into v_next from public.events e where e.id = r.next_id;
  if public.places_left(v_past) = 0 or public.places_left(v_next) = 0 then
    raise exception 'an event filled up just now; run this again' using errcode = '55000';
  end if;
  select c.* into v_host from public.cafes c where c.id = v_past.cafe_id;

  -- Five more brands. The two shortest cards are the full one and the nearly full one.
  select array_agg(t.id order by t.card_slots, t.x), array_agg(t.card_slots::integer order by t.card_slots, t.x) into v_cafes, v_slots
    from (select o.id, o.x, b.card_slots
            from (select distinct on (c.brand_id) c.id, c.brand_id, private.sample_rand(p_seed, 'adopt/cafe/' || c.id) as x
                    from private.sample_adopt_cafes(v_user) c
                   where c.brand_id <> v_host.brand_id and c.city = v_host.city
                   order by c.brand_id, x) o
            join public.brands b on b.id = o.brand_id
           order by o.x, o.id
           limit 5) t;
  if coalesce(cardinality(v_cafes), 0) < 5 then
    raise exception 'fewer than six sample brands suit this account' using errcode = '55000';
  end if;
  v_cafes := v_cafes || v_host.id;
  v_slots := v_slots || (select b.card_slots::integer from public.brands b where b.id = v_host.brand_id);

  -- The drinks on each card, in visits of one to three. The visit to card 3 and the one to the
  -- event are added below.
  foreach v_card in array array[1, 2, 4, 5, 6] loop
    v_left := case v_card
      when 1 then v_slots[1]
      when 2 then v_slots[2] - 2
      else 2 + floor(private.sample_rand(p_seed, 'adopt/punches/' || v_card) * least(v_slots[v_card] - 4, 4))::integer
             - case when v_card = 6 then 1 else 0 end end;
    while v_left > 0 loop
      v_cups := least(v_left, private.sample_pick(
        private.sample_rand(p_seed, 'adopt/drinks/' || v_card || '/' || v_left), array[0.5, 0.35, 0.15]));
      v_cards := v_cards || v_card;
      v_drinks := v_drinks || v_cups;
      v_left := v_left - v_cups;
    end loop;
  end loop;
  select array_agg(t.card order by t.x, t.i), array_agg(t.drinks order by t.x, t.i) into v_cards, v_drinks
    from (select s.*, private.sample_rand(p_seed, 'adopt/order/' || s.i) as x
            from unnest(v_cards, v_drinks) with ordinality s(card, drinks, i)) t;

  -- Scanned at the event from 25 minutes before its start to 45 after it.
  v_event_at := date_trunc('second', v_past.starts_at
    + (private.sample_rand(p_seed, 'adopt/came at') * 70 - 25) * interval '1 minute');
  v_event_day := (v_event_at at time zone c_tz)::date;

  -- Card 3: today if the café has been open for a while, otherwise yesterday. At least 20 minutes
  -- ago, so that no counter can still undo it.
  v_minute := floor(extract(epoch from (now() at time zone c_tz) - v_today::timestamp) / 60)::integer - 20;
  select private.sample_day_hours(c.hours, v_today) into v_hours from public.cafes c where c.id = v_cafes[3];
  if least(v_minute, v_hours[2] - 10) >= v_hours[1] + 30 then
    v_single_at := private.sample_at(v_today, v_hours[1] + 5
      + private.sample_rand(p_seed, 'adopt/single') * (least(v_minute, v_hours[2] - 10) - v_hours[1] - 5));
  else
    select private.sample_day_hours(c.hours, v_today - 1) into v_hours from public.cafes c where c.id = v_cafes[3];
    v_single_at := least(now() - interval '20 minutes', private.sample_at(v_today - 1, v_hours[1] + 5
      + private.sample_rand(p_seed, 'adopt/single') * (least(v_hours[2], 1440) - v_hours[1] - 15)));
  end if;

  -- How many of the other visits fall in this season: whatever ends nearest the middle.
  select coalesce(array_agg(t.day order by t.day) filter (where t.day < v_month), '{}'),
         coalesce(array_agg(t.day order by t.day) filter (where t.day >= v_month), '{}')
    into v_before, v_season
    from (select v_today - i as day from generate_series(2, 41) i) t
   where t.day <> v_event_day;
  with board as (
    select t.xp
      from public.season_totals t
      join public.seasons s on s.id = t.season_id
      join public.users u on u.id = t.user_id
     where s.city = v_host.city and s.starts_at = v_month::timestamp at time zone c_tz
       and t.xp > 0 and t.user_id <> v_user and not u.hidden_from_boards
  ), planned as (
    select m.m, d.card, d.drinks, d.day
      from generate_series(greatest(0, cardinality(v_cards) - cardinality(v_before)),
                           least(cardinality(v_cards), cardinality(v_season))) m(m)
      cross join lateral private.sample_adopt_days(v_cards, v_drinks, v_before, v_season, m.m) d
    union all
    select m.m, x.card, 1, x.day
      from generate_series(0, cardinality(v_cards)) m(m)
      cross join (values (3, (v_single_at at time zone c_tz)::date), (6, v_event_day)) x(card, day)
  ), card as (
    select p.m, p.card, min(p.day) as first_day,
           coalesce(sum(least(p.drinks, 3)) filter (where p.day >= v_month), 0) * 10 as xp
      from planned p group by p.m, p.card
  ), earned as (
    select c.m, sum(c.xp + case when c.first_day >= v_month then 40 else 0 end)
             + case when v_event_day >= v_month then 30 else 0 end
             + coalesce((select sum(x.delta) from public.xp_ledger x join public.seasons s on s.id = x.season_id
                          where x.user_id = v_user and s.city = v_host.city
                            and s.starts_at = v_month::timestamp at time zone c_tz), 0) as xp
      from card c group by c.m having count(*) = 6
  )
  select e.m into v_new
    from earned e
   order by abs((1 + (select count(*) from board b where b.xp >= e.xp))::numeric
                / (1 + (select count(*) from board)) - 0.5), e.m
   limit 1;

  -- Both communities, and both events. The first Going is not an answer about showing the name,
  -- so the app still asks.
  insert into public.community_members (community_id, user_id, created_at)
  select m.id, v_user, greatest(m.created_at, e.created_at) + case when e.id = v_past.id then interval '0'
           else (now() - greatest(m.created_at, e.created_at)) * private.sample_rand(p_seed, 'adopt/since') end
    from public.events e join public.communities m on m.id = e.community_id
   where e.id in (v_past.id, v_next.id);
  insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
  select t.id, v_user, 'going', t.at, t.at
    from (select e.id, m.created_at + (least(now(), e.starts_at) - m.created_at)
                   * private.sample_rand(p_seed, 'adopt/said/' || e.id) as at
            from public.events e
            join public.community_members m on m.community_id = e.community_id and m.user_id = v_user
           where e.id in (v_past.id, v_next.id)) t;

  -- The visits, oldest first.
  for r in
    select d.k, d.card, d.drinks, null::uuid as event_id,
           private.sample_at(d.day, h.h[1] + 5 + (least(h.h[2], 1440) - h.h[1] - 15)
             * (private.sample_rand(p_seed, 'adopt/time/' || d.k) + private.sample_rand(p_seed, 'adopt/more/' || d.k)) / 2) as at
      from private.sample_adopt_days(v_cards, v_drinks, v_before, v_season, v_new) d
      join public.cafes c on c.id = v_cafes[d.card]
      cross join lateral (select private.sample_day_hours(c.hours, d.day) as h) h
    union all select 101, 6, 1, v_past.id, v_event_at
    union all select 102, 3, 1, null, v_single_at
    order by 5, 1
  loop
    select c.* into v_cafe from public.cafes c where c.id = v_cafes[r.card];
    select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

    -- Nobody is in two places within 20 minutes; the event keeps its time.
    v_at := r.at;
    while r.event_id is null and (abs(extract(epoch from v_at - v_event_at)) <= 1200 or exists (
      select 1 from public.visits v
       where v.user_id = v_user and v.created_at between v_at - interval '20 minutes' and v_at + interval '20 minutes'))
    loop
      v_at := v_at - interval '25 minutes';
    end loop;

    -- The season, on record as the loader's are, if no visit has needed it yet.
    with made as (
      insert into public.seasons (id, city, starts_at, ends_at)
      select private.sample_uuid('season/' || v_cafe.city || '/' || t.m::date), v_cafe.city,
             t.m at time zone c_tz, (t.m + interval '1 month') at time zone c_tz
        from (select date_trunc('month', v_at at time zone c_tz) as m) t
      on conflict (city, starts_at) do nothing
      returning id
    )
    insert into private.sample_rows (kind, id, n) select 'season', made.id, 1 from made;

    select s.id into v_staff
      from public.cafe_staff s
      join private.sample_rows x on x.kind = 'staff' and x.id = s.id
     where s.cafe_id = v_cafe.id and s.role = 'barista' and s.removed_at is null
     order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || (v_at at time zone c_tz)::date), s.id
     limit 1;

    v_visits := v_visits || private.sample_uuid('adopt/' || v_user || '/' || r.k);
    perform private.sample_visit(v_visits[cardinality(v_visits)], v_cafe, v_brand, v_staff, v_user, r.drinks, v_at, r.event_id);
  end loop;

  insert into private.sample_adoptions (user_id, seed, visits, communities, events)
  values (v_user, p_seed, v_visits, array[v_past.community_id, v_next.community_id], array[v_past.id, v_next.id]);

  select k.place, k.people into v_place, v_people from private.sample_rank(v_user, v_host.city) k;
  return (
    select jsonb_build_object(
      'visits', count(*), 'drinks', sum(v.drinks), 'cafes', count(distinct v.cafe_id),
      'cards', (select count(distinct p.brand_id) from public.punch_ledger p where p.visit_id = any (v_visits)),
      'rewards_ready', (select count(*) from public.rewards w where w.visit_id = any (v_visits)),
      'xp', (select sum(x.delta) from public.xp_ledger x where x.visit_id = any (v_visits)),
      'communities', 2, 'going', 1, 'attended', count(v.event_id),
      -- Null when nothing falls in this season yet.
      'rank', v_place, 'rank_of', v_people,
      'rank_in_middle', coalesce(v_place between 0.3 * v_people and 0.7 * v_people, false))
      from public.visits v where v.id = any (v_visits));
end;
$$;

-- Takes the history of one account away again. The account, and what the person did, stays.
create or replace function private.sample_unadopt(p_phone text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_visits uuid[];
begin
  perform private.sample_guard();
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));
  delete from private.sample_adoptions a where a.user_id = private.sample_account(p_phone)
  returning a.visits into v_visits;
  if not found then
    raise exception 'this account has no sample history' using errcode = 'P0002';
  end if;
  return jsonb_build_object('visits_removed', cardinality(v_visits));
end;
$$;

-- The owner of the database only.
revoke all on function private.sample_adoption_removed() from public, anon, authenticated;
revoke all on function private.sample_rows_unadopt() from public, anon, authenticated;
revoke all on function private.sample_account(text) from public, anon, authenticated;
revoke all on function private.sample_adopt_cafes(uuid) from public, anon, authenticated;
revoke all on function private.sample_adopt_days(integer[], integer[], date[], date[], integer) from public, anon, authenticated;
revoke all on function private.sample_rank(uuid, text) from public, anon, authenticated;
revoke all on function private.sample_adopt(text, integer) from public, anon, authenticated;
revoke all on function private.sample_unadopt(text) from public, anon, authenticated;
