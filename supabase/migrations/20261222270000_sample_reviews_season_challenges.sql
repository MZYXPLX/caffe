-- The rest of the sample world (D105): reviews, a finished season, challenges, and the PIN 0000 for
-- sample staff. See "Reviews, seasons and challenges" in supabase/README.md.
--
--   private.sample_season(seed)      closes the months that have ended
--   private.sample_challenges(seed)  this month's challenges, with everyone's progress
--   private.sample_reviews(seed)     reviews with replies; the scores follow from them
--   private.sample_pins()            0000 for every sample staff member
--
-- sample_load calls them last. Each also works on its own on a world that is already loaded, keeps
-- the history a test account was given, and changes nothing when called a second time. Test
-- databases only, and no app role can call any of it.
--
-- Everything still goes by the rules of a real visit: where the world has too few people on a board
-- or too few visitors at a café, private.sample_fill adds visits through private.sample_visit.

-- 'challenge' is a row the loader made. 'closed' is a season it closed, also when the season itself
-- is not its own; unload opens it again, so that it closes later without the sample people.
alter table private.sample_rows
  drop constraint sample_rows_kind_check,
  add constraint sample_rows_kind_check check (
    kind in ('user', 'brand', 'cafe', 'staff', 'community', 'event', 'season', 'challenge', 'closed'));

-- ---------------------------------------------------------------------------
-- One visit in the past, as in 20261222190000_sample_data.sql, and now it moves the person's
-- challenges as private.record_visit_core does. A total keeps the time of its latest XP, also when a
-- visit is added before one that is already there.
-- ---------------------------------------------------------------------------
create or replace function private.sample_visit(
  p_visit_id uuid,
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_drinks integer,
  p_at timestamptz,
  p_event_id uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_punches integer;
  v_filled integer := 0;
  v_reward_id uuid;
  v_day_start timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
  v_checkins integer;
  v_counted integer;
  v_first boolean;
  v_xp integer := 0;
  v_xp_event integer := 0;
  v_attends boolean := p_event_id is not null and not exists (
    select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p_user_id);
  v_season uuid;
  v_challenges jsonb;
  v_reached timestamptz := p_at;
begin
  -- Today's earlier check-ins with drinks here, the drinks that already counted, and whether this is the
  -- customer's first live visit to the café.
  select count(*) filter (where v.drinks > 0 and v.created_at >= v_day_start
                            and v.created_at < v_day_start + interval '1 day'),
         count(*) = 0
    into v_checkins, v_first
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id and v.undone_at is null;
  select coalesce(sum(x.delta), 0) / 10 into v_counted
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit' and v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  insert into public.visits (id, user_id, cafe_id, staff_id, drinks, method, code_window, event_id, created_at)
  values (p_visit_id, p_user_id, p_cafe.id, p_staff_id, p_drinks, 'pass', private.code_window(p_at),
          case when v_attends then p_event_id end, p_at);

  -- Punches and full cards. No drinks, no card.
  if p_drinks > 0 then
    insert into public.cards (user_id, brand_id, created_at, updated_at)
    values (p_user_id, p_brand.id, p_at, p_at)
    on conflict (user_id, brand_id) do nothing;
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id, created_at)
    values (p_user_id, p_brand.id, p_cafe.id, p_drinks, 'visit', p_visit_id, p_staff_id, p_at);
    select c.punches + p_drinks into v_punches
      from public.cards c where c.user_id = p_user_id and c.brand_id = p_brand.id;

    while v_punches >= p_brand.card_slots loop
      v_filled := v_filled + 1;
      v_reward_id := private.sample_uuid('reward/' || p_visit_id || '/' || v_filled);
      insert into public.rewards (id, user_id, brand_id, cafe_id, visit_id, reward_text, created_at, expires_at)
      values (v_reward_id, p_user_id, p_brand.id, p_cafe.id, p_visit_id, p_brand.reward_text, p_at,
              p_at + interval '90 days');
      insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, created_at)
      values (p_user_id, p_brand.id, p_cafe.id, -p_brand.card_slots, 'card_full', p_visit_id, v_reward_id,
              p_staff_id, p_at);
      v_punches := v_punches - p_brand.card_slots;
    end loop;

    update public.cards c set punches = v_punches, updated_at = p_at
     where c.user_id = p_user_id and c.brand_id = p_brand.id;
  end if;

  -- XP: 10 per drink, for 3 drinks and 2 check-ins per café per day; 40 for a first visit.
  if v_checkins < 2 then
    v_xp := 10 * greatest(0, least(p_drinks, 3 - v_counted));
  end if;

  -- Attendance: 30 for an event, at most 2 events a day, none for the community's organisers.
  if v_attends then
    insert into public.event_attendance (event_id, user_id, visit_id, created_at)
    values (p_event_id, p_user_id, p_visit_id, p_at);
    if not exists (
      select 1 from public.events e join public.community_roles o on o.community_id = e.community_id
       where e.id = p_event_id and o.user_id = p_user_id
    ) and (
      select count(*) from public.xp_ledger x join public.visits v on v.id = x.visit_id
       where x.user_id = p_user_id and x.source = 'event' and v.undone_at is null
         and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
    ) < 2 then
      v_xp_event := 30;
    end if;
  end if;

  if v_xp > 0 or v_first or v_xp_event > 0 then
    v_season := private.season_for(p_cafe.city, p_at);
    if v_xp > 0 then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, v_xp, 'visit', p_visit_id::text, p_cafe.id, p_visit_id, p_at);
    end if;
    if v_first then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, 40, 'first_visit', p_visit_id::text, p_cafe.id, p_visit_id, p_at);
      v_xp := v_xp + 40;
    end if;
    if v_xp_event > 0 then
      -- The last part counts undone awards; sample visits are never undone.
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, v_xp_event, 'event', concat_ws(':', p_event_id, p_user_id, 0),
              p_cafe.id, p_visit_id, p_at);
      v_xp := v_xp + v_xp_event;
    end if;
  end if;

  -- Challenges this visit moves, and the XP of any it completes. That XP dates from the visit that
  -- made the last step, which can be a later one.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, p_at);
  if v_challenges <> '[]'::jsonb then
    v_season := coalesce(v_season, private.season_for(p_cafe.city, p_at));
    v_xp := v_xp + (select sum((c.c ->> 'xp')::integer)::integer from jsonb_array_elements(v_challenges) c(c));
    select greatest(p_at, max(x.created_at)) into v_reached
      from public.xp_ledger x
     where x.user_id = p_user_id and x.season_id = v_season and x.source = 'challenge';
  end if;

  if v_xp > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp, v_reached)
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = greatest(public.season_totals.reached_at, excluded.reached_at);
  end if;

  if p_drinks > 10 then
    insert into public.flags (id, kind, cafe_id, user_id, staff_id, visit_id, detail, created_at)
    values (private.sample_uuid('flag/' || p_visit_id), 'large_order', p_cafe.id, p_user_id, p_staff_id,
            p_visit_id, jsonb_build_object('drinks', p_drinks), p_at);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- What each function below does first: the mark, the seed, one at a time, a loaded world. Returns
-- when the world was loaded: each load makes its people anew, and nobody can sign in as one.
create function private.sample_ready(p_seed integer)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  v_loaded timestamptz;
begin
  perform private.sample_guard();
  if p_seed is null then
    raise exception 'give a seed number' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));
  select min(a.updated_at) into v_loaded
    from auth.users a join private.sample_rows s on s.kind = 'user' and s.id = a.id;
  if v_loaded is null then
    raise exception 'the sample world is not loaded' using errcode = '55000';
  end if;
  return v_loaded;
end;
$$;

-- The season of a city at a moment. One that is not there yet is made as sample_history makes it, on
-- record.
create function private.sample_season_at(p_city text, p_at timestamptz)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_month timestamp := date_trunc('month', p_at at time zone 'Asia/Karachi');
begin
  with made as (
    insert into public.seasons (id, city, starts_at, ends_at)
    values (private.sample_uuid('season/' || p_city || '/' || v_month::date), p_city,
            v_month at time zone 'Asia/Karachi', (v_month + interval '1 month') at time zone 'Asia/Karachi')
    on conflict (city, starts_at) do nothing
    returning id
  )
  insert into private.sample_rows (kind, id, n) select 'season', made.id, 1 from made
  on conflict (kind, id) do nothing;
  return (select s.id from public.seasons s
           where s.city = p_city and s.starts_at = v_month at time zone 'Asia/Karachi');
end;
$$;

-- One more visit between two moments, by p_user_id or at p_cafe_id; the other is chosen. Always to
-- a brand the person has never visited, so it changes none of their cards, first visits or rewards,
-- and never before the café's first visit, so its opening date stands. False when nothing fits.
create function private.sample_extra_visit(
  p_seed integer, p_key text, p_user_id uuid, p_cafe_id uuid, p_from timestamptz, p_to timestamptz
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_first date := (p_from at time zone c_tz)::date;
  v_days integer := (p_to at time zone c_tz)::date - (p_from at time zone c_tz)::date + 1;
  v_cafe public.cafes;
  v_brand public.brands;
  v_staff uuid;
  r record;
begin
  if p_to <= p_from then
    return false;
  end if;

  select w.person, w.cafe_id, w.at, w.n into r
    from (
      select s.id as person, s.n, k.id as cafe_id, k.brand_id, k.visitors, j.j, t.at
        from private.sample_rows s
        cross join (
          select c.id, c.brand_id, c.hours, x.n,
                 (select min(v.created_at) from public.visits v where v.cafe_id = c.id) as first_at,
                 (select count(distinct v.user_id) from public.visits v where v.cafe_id = c.id) as visitors
            from private.sample_rows x
            join public.cafes c on c.id = x.id
           where x.kind = 'cafe' and c.status = 'live'
             and case when p_cafe_id is not null then c.id = p_cafe_id
                      -- Not the quietest fifth: those stay quiet.
                      else x.n <= (select count(*) - count(*) / 5 from private.sample_rows q where q.kind = 'cafe') end
        ) k
        cross join generate_series(1, 4) j(j)
        cross join lateral (
          select v_first + floor(private.sample_rand(p_seed, 'extra/day/' || s.n || '/' || k.n || '/' || j.j) * v_days)::integer as day
        ) d
        cross join lateral (select private.sample_day_hours(k.hours, d.day) as h) h
        cross join lateral (
          select private.sample_at(d.day, h.h[1] + 5
                   + private.sample_rand(p_seed, 'extra/time/' || s.n || '/' || k.n || '/' || j.j) * (h.h[2] - h.h[1] - 10)) as at
        ) t
       where s.kind = 'user'
         and case when p_user_id is not null then s.id = p_user_id else s.n between 19 and 135 end
         and h.h is not null
         and t.at >= greatest(p_from, k.first_at) and t.at < p_to and k.first_at is not null
    ) w
   where not private.is_brand_staff(w.person, w.brand_id)
     and not exists (select 1 from public.visits v join public.cafes c on c.id = v.cafe_id
                      where v.user_id = w.person and c.brand_id = w.brand_id)
     and not exists (select 1 from public.visits v
                      where v.user_id = w.person
                        and v.created_at between w.at - interval '20 minutes' and w.at + interval '20 minutes')
   order by w.visitors < 9 desc, private.sample_rand(p_seed, 'extra/' || p_key || '/' || w.n || '/' || w.cafe_id || '/' || w.j),
            w.n, w.cafe_id, w.j
   limit 1;
  if not found then
    return false;
  end if;

  select c.* into v_cafe from public.cafes c where c.id = r.cafe_id;
  select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;
  select s.id into v_staff
    from public.cafe_staff s
    join private.sample_rows x on x.kind = 'staff' and x.id = s.id
   where s.cafe_id = v_cafe.id and s.role = 'barista' and s.removed_at is null
   order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || (r.at at time zone c_tz)::date), s.id
   limit 1;
  if not found then
    return false;
  end if;

  perform private.sample_season_at(v_cafe.city, r.at);
  perform private.sample_visit(private.sample_uuid('visit/extra/' || r.person || '/' || r.cafe_id), v_cafe, v_brand,
    v_staff, r.person, case when private.sample_rand(p_seed, 'extra/drinks/' || r.n || '/' || r.cafe_id) < 0.7 then 1 else 2 end,
    r.at);

  -- An account is older than its first visit.
  update public.users u set created_at = r.at - interval '5 minutes'
   where u.id = r.person and u.created_at > r.at - interval '5 minutes';
  update auth.users a set created_at = u.created_at, phone_confirmed_at = u.created_at
    from public.users u
   where u.id = r.person and a.id = u.id and a.created_at > u.created_at;
  return true;
end;
$$;

-- Enough people for the boards and for reviews: at least 112 sample people on last month's and this
-- month's board, so that a list with 49 above and 50 below scrolls, and at least 6 to 9 visitors at
-- every café but the quietest fifth. Early in a month, as many as the days so far allow. Nothing is
-- added to a season that is closed. Returns how many visits it added.
create function private.sample_fill(p_seed integer, p_loaded timestamptz)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  c_board constant integer := 112;
  v_latest constant timestamptz := now() - interval '20 minutes';
  v_added integer := 0;
  v_need integer;
  v_season public.seasons;
  v_id uuid;
  v_month timestamptz;
  v_from timestamptz;
  v_city text;
  r record;
begin
  -- The city with most sample cafés.
  select c.city into v_city
    from private.sample_rows s join public.cafes c on c.id = s.id
   where s.kind = 'cafe' group by c.city order by count(*) desc, c.city limit 1;

  foreach v_month in array array[
    (date_trunc('month', now() at time zone c_tz) - interval '1 month') at time zone c_tz,
    date_trunc('month', now() at time zone c_tz) at time zone c_tz]
  loop
    v_id := private.sample_season_at(v_city, v_month);
    select s.* into v_season from public.seasons s where s.id = v_id;
    continue when v_season.closed_at is not null;
    select c_board - count(*)::integer into v_need
      from public.season_totals t
      join private.sample_rows s on s.kind = 'user' and s.id = t.user_id
      join public.users u on u.id = t.user_id
     where t.season_id = v_season.id and t.xp > 0 and not u.hidden_from_boards;
    for r in
      select s.id
        from private.sample_rows s join public.users u on u.id = s.id
       where s.kind = 'user' and s.n between 19 and 135 and not u.hidden_from_boards
         and not exists (select 1 from public.season_totals t
                          where t.user_id = s.id and t.season_id = v_season.id and t.xp > 0)
       order by private.sample_rand(p_seed, 'extra/who/' || v_month::text || '/' || s.n), s.n
    loop
      exit when v_need <= 0;
      if private.sample_extra_visit(p_seed, 'board', r.id, null, v_season.starts_at, least(v_season.ends_at, v_latest)) then
        v_need := v_need - 1;
        v_added := v_added + 1;
      end if;
    end loop;
  end loop;

  for r in
    select c.id, c.city, 6 + floor(private.sample_rand(p_seed, 'extra/visitors/' || c.id) * 4)::integer as want
      from private.sample_rows s join public.cafes c on c.id = s.id
     where s.kind = 'cafe'
       and s.n <= (select count(*) - count(*) / 5 from private.sample_rows q where q.kind = 'cafe')
     order by s.n, s.id
  loop
    v_from := greatest(p_loaded - interval '55 days',
      (select max(s.ends_at) from public.seasons s where s.city = r.city and s.closed_at is not null));
    select r.want - count(distinct v.user_id)::integer into v_need
      from public.visits v
      join private.sample_rows s on s.kind = 'user' and s.id = v.user_id
     where v.cafe_id = r.id and v.undone_at is null and v.created_at >= p_loaded - interval '55 days';
    for i in 1..v_need loop
      exit when not private.sample_extra_visit(p_seed, 'cafe', null, r.id, v_from, v_latest);
      v_added := v_added + 1;
    end loop;
  end loop;
  return v_added;
end;
$$;

-- Works out the results of seasons the loader closed once more, after the history of a test account
-- came or went. The time of closing and who has seen their result stay.
create function private.sample_reclose(p_seasons uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_seen jsonb;
  r record;
begin
  for r in
    select s.id, s.closed_at
      from public.seasons s
      join private.sample_rows x on x.kind = 'closed' and x.id = s.id
     where s.id = any (p_seasons) and s.closed_at is not null
     order by s.starts_at, s.id
  loop
    select coalesce(jsonb_object_agg(o.user_id, o.seen_at), '{}') into v_seen
      from public.season_results o where o.season_id = r.id and o.seen_at is not null;
    delete from public.season_results o where o.season_id = r.id;
    update public.seasons s set closed_at = null, people = null, top_xp = null where s.id = r.id;
    perform private.close_seasons(r.closed_at);
    update public.season_results o
       set created_at = r.closed_at, seen_at = (v_seen ->> o.user_id::text)::timestamptz
     where o.season_id = r.id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- A finished season
-- ---------------------------------------------------------------------------

-- Closes every month that has ended, as the scheduler does (private.close_seasons), after making
-- sure enough people are on the boards. A test account with a history gets its result too. Run it
-- again when a new month has begun.
create function private.sample_season(p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_loaded timestamptz := private.sample_ready(p_seed);
  v_start constant timestamptz := date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi';
  v_added integer;
  v_open uuid[];
  v_closed integer;
begin
  v_added := private.sample_fill(p_seed, v_loaded);

  select array_agg(s.id) into v_open from public.seasons s where s.closed_at is null;
  v_closed := private.close_seasons(now());
  insert into private.sample_rows (kind, id, n)
  select 'closed', s.id, row_number() over (order by s.starts_at, s.id)::integer
    from public.seasons s where s.id = any (v_open) and s.closed_at is not null
  on conflict (kind, id) do nothing;

  return jsonb_build_object(
    'visits_added', v_added,
    'closed', v_closed,
    'last_season_people', (select max(s.people) from public.seasons s where s.ends_at = v_start),
    'this_season_people', (
      select max(t.people) from (
        select count(*) as people
          from public.season_totals o
          join public.seasons s on s.id = o.season_id and s.starts_at = v_start
          join public.users u on u.id = o.user_id
         where o.xp > 0 and not u.hidden_from_boards
         group by s.id) t));
end;
$$;

-- ---------------------------------------------------------------------------
-- Challenges
-- ---------------------------------------------------------------------------

-- Four challenges for the running month in each city with sample cafés, from its first day, and the
-- progress that everyone's visits so far have made: the sample people's and the test accounts' with
-- a history. Visits after this move them through sample_visit or the counter. create_challenge is not
-- used because it refuses a start in the past.
create function private.sample_challenges(p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_start constant timestamptz := date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi';
  v_season uuid;
  v_added integer;
  v_added_all integer := 0;
  v_changes jsonb;
  v_city text;
  r record;
begin
  perform private.sample_ready(p_seed);

  for v_city in
    select distinct c.city from private.sample_rows s join public.cafes c on c.id = s.id
     where s.kind = 'cafe' order by 1
  loop
    v_season := private.sample_season_at(v_city, now());
    with given as (
      select private.sample_uuid('challenge/' || v_season || '/' || t.i) as id, t.*
        from (values
          (1, 'neighbourhoods', '{"goal": 5}'::jsonb, 'Visit cafés in 5 neighbourhoods this month',
           'Visit cafés in 5 neighbourhoods', 150),
          (2, 'new_cafes', '{"goal": 4}', 'Try 4 partner cafés you have not visited',
           'Try 4 partner cafés you have not visited', 100),
          (3, 'early', '{"goal": 3, "before_minutes": 720}', 'Check in before noon 3 times',
           'Check in before noon 3 times', 80),
          (4, 'neighbourhoods', '{"goal": 2}', 'Visit cafés in 2 neighbourhoods this month',
           'Visit cafés in 2 neighbourhoods', 30)
        ) t(i, kind, params, title, short_title, xp)
    ), noted as (
      insert into private.sample_rows (kind, id, n) select 'challenge', g.id, g.i from given g
      on conflict (kind, id) do nothing
    )
    insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
    select g.id, s.id, g.kind, g.params, g.title, g.short_title, g.xp, s.starts_at, s.ends_at
      from given g join public.seasons s on s.id = v_season
    on conflict (id) do nothing;
    get diagnostics v_added = row_count;
    v_added_all := v_added_all + v_added;

    for r in
      select p.id
        from (select s.id from private.sample_rows s where s.kind = 'user'
              union select a.user_id from private.sample_adoptions a) p
       where exists (select 1 from public.visits v join public.cafes c on c.id = v.cafe_id
                      where v.user_id = p.id and c.city = v_city and v.undone_at is null and v.created_at >= v_start)
       order by p.id
    loop
      v_changes := private.update_challenges(r.id, v_city, now());
      if v_changes <> '[]'::jsonb then
        insert into public.season_totals (user_id, season_id, xp, reached_at)
        select r.id, v_season, sum((c.c ->> 'xp')::integer),
               (select max(x.created_at) from public.xp_ledger x
                 where x.user_id = r.id and x.season_id = v_season and x.source = 'challenge')
          from jsonb_array_elements(v_changes) c(c)
        on conflict (user_id, season_id) do update
          set xp = public.season_totals.xp + excluded.xp,
              reached_at = greatest(public.season_totals.reached_at, excluded.reached_at);
      end if;
    end loop;
  end loop;

  return (
    select jsonb_build_object(
             'challenges', count(distinct h.id),
             'added', v_added_all,
             'finished', count(p.completed_at),
             'part_way', count(p.user_id) - count(p.completed_at),
             'xp', coalesce(sum(p.xp_paid), 0))
      from private.sample_rows s
      join public.challenges h on h.id = s.id and h.ends_at > now()
      left join public.challenge_progress p on p.challenge_id = h.id
     where s.kind = 'challenge');
end;
$$;

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------

-- Reviews by sample people of sample cafés they visited, each written within two days of a visit, and
-- replies from the owner to some. Most cafés get 5 or more and are ranked; the quietest fifth and a
-- few others get at most 4 and stay "New". Every café has its own level, so the scores differ. A test
-- account with a history writes nothing. The trigger on reviews brings the scores up to date.
-- The words are invented and general, and name no café. Once there are reviews it adds no more.
create function private.sample_reviews(p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  -- Ten for 5 stars, ten for 4, ten for 3, ten for 2 and 1.
  c_text constant text[] := array[
    'One of the better flat whites I have had in the city.',
    'Good coffee, kind people and a table by the window.',
    'I come here most weeks and it has not let me down yet.',
    'The cappuccino was just right and came quickly.',
    'An easy place to sit for an hour. The coffee is excellent.',
    'Everything we ordered was good, and nobody rushed us.',
    'They got the order right and remembered it the next time.',
    'Lovely cortado. I went back for another.',
    'Worth the drive. The coffee is the reason to go.',
    'Clean, friendly, and the coffee is strong without being bitter.',
    'Good coffee and fair service. I would go again.',
    'The latte was very good. The cake was a little dry.',
    'Nice room and good coffee, though it fills up fast.',
    'Solid coffee. The music was a bit loud for me.',
    'I liked it. Parking took longer than the coffee.',
    'Good espresso and comfortable chairs.',
    'A pleasant hour with a friend. The menu could be longer.',
    'Coffee was hot and well made. The tables are close together.',
    'I have been a few times and it is always about the same, which I like.',
    'Good place to meet someone. It gets warm in the afternoon.',
    'The coffee is fine, but I expected a little more.',
    'We waited a while for two drinks. They were good when they came.',
    'Nice place, average coffee.',
    'It depends who is behind the counter. The cup before this one was better.',
    'Comfortable seats, but my coffee was not very hot.',
    'All right for a quick stop.',
    'The room is nice. The prices are a bit high for the size of the cup.',
    'Decent coffee, slow service on the evening we went.',
    'Fine for a chat, too noisy to work.',
    'Not bad. I would try something else from the menu next time.',
    'My coffee was cold and took a long time to arrive.',
    'It was very busy and nobody came to the table for a while.',
    'The coffee tasted burnt on the day I went.',
    'They got the order wrong, and then it took a while to fix.',
    'Too loud to talk, and the table had not been wiped.',
    'I wanted to like it, but the coffee was weak.',
    'A long wait, and a small cup for the price.',
    'The air conditioning was off and the room was hot.',
    'Service was slow and a little short with us.',
    'Not for me. The drink was far too sweet.'];
  -- A second sentence: six for 4 and 5 stars, six for the rest.
  c_more constant text[] := array[
    'Evenings are busier than mornings.',
    'The seats at the back are the best ones.',
    'Paying was quick.',
    'They were kind to my parents too.',
    'I usually go on my own with a book.',
    'Water comes without asking.',
    'Perhaps it was just a bad day.',
    'I may give it another try.',
    'The person who served us did say sorry.',
    'Weekdays are probably better.',
    'The cake was good, to be fair.',
    'My friend was happier with hers.'];
  c_reply constant text[] := array[
    'Thank you for coming, and for taking the time to write this.',
    'Glad you enjoyed it. See you again soon.',
    'Thank you. I have passed this on to the team.',
    'It was good to have you here. Come back any time.',
    'Thanks for the note. We are glad the coffee was right.',
    'Thank you. We will keep a table for you.',
    'Sorry about that. We have talked it through with the team.',
    'Thank you for telling us. We will do better next time.',
    'That is not how we want it to be. Tell us at the counter next time and we will make it again.',
    'Sorry it was not better. We have changed how we work on busy evenings.',
    'You are right, and we are looking at it. Thank you for writing.',
    'We are sorry this visit was not a good one. We hope you will give us another chance.'];
  v_loaded timestamptz := private.sample_ready(p_seed);
  v_visits integer := 0;
  v_added integer := 0;
begin
  if not exists (select 1 from public.reviews r join private.sample_rows s on s.kind = 'user' and s.id = r.user_id) then
    v_visits := private.sample_fill(p_seed, v_loaded);

    with cafe as (
      select c.id, c.brand_id, s.n <= t.total - t.total / 5 as main,
             private.sample_rand(p_seed, 'review/few/' || c.id) as few,
             private.sample_rand(p_seed, 'review/share/' || c.id) as share,
             3.1 + 1.7 * private.sample_rand(p_seed, 'review/level/' || c.id) as level,
             private.sample_rand(p_seed, 'review/mood/' || c.id) < 0.5 as quiet
        from private.sample_rows s
        join public.cafes c on c.id = s.id
        cross join (select count(*) as total from private.sample_rows q where q.kind = 'cafe') t
       where s.kind = 'cafe' and c.status = 'live'
    ), visited as (
      select v.id, v.cafe_id, v.user_id, v.created_at, s.n
        from public.visits v
        join private.sample_rows s on s.kind = 'user' and s.id = v.user_id
        join cafe c on c.id = v.cafe_id
       where v.undone_at is null and v.created_at >= v_loaded - interval '60 days' and v.created_at < now()
         and private.review_access(v.user_id, v.cafe_id) ->> 'kind' <> 'staff'
    ), written as (
      -- One visit of each person to each café, and a moment within the two days after it.
      select distinct on (v.cafe_id, v.user_id) v.cafe_id, v.user_id, v.n, v.cafe_id || '/' || v.n as key,
             greatest(v.created_at, date_trunc('second', v.created_at + least(interval '48 hours', now() - v.created_at)
               * (0.02 + 0.98 * private.sample_rand(p_seed, 'review/after/' || v.id)))) as at
        from visited v
       order by v.cafe_id, v.user_id, private.sample_rand(p_seed, 'review/visit/' || v.id), v.id
    ), placed as (
      select w.*, count(*) over (partition by w.cafe_id) as visitors,
             row_number() over (partition by w.cafe_id
               order by private.sample_rand(p_seed, 'review/who/' || w.key), w.n) as place
        from written w
    ), chosen as (
      select p.*, c.level, c.quiet,
             greatest(1, least(5, round(c.level + 1.6 * (
               private.sample_rand(p_seed, 'review/a/' || p.key) + private.sample_rand(p_seed, 'review/b/' || p.key)
               + private.sample_rand(p_seed, 'review/c/' || p.key) - 1.5))))::integer as stars,
             private.sample_rand(p_seed, 'review/parts/' || p.key) as gave,
             private.sample_rand(p_seed, 'review/text/' || p.key) < 0.6 as says
        from placed p
        join cafe c on c.id = p.cafe_id
       where p.place <= case when not c.main then floor(c.share * 5)
                             when c.few < 0.12 then 1 + floor(c.share * 4)
                             else greatest(5, round(p.visitors * (0.3 + 0.3 * c.share))) end
    ), parted as (
      select o.*, case when o.stars = 5 then 0 when o.stars = 4 then 1 when o.stars = 3 then 2 else 3 end as band,
             case when o.gave < 0.88 then k.coffee end as coffee,
             case when o.gave < 0.78 then k.atmosphere end as atmosphere,
             case when o.gave < 0.78 then k.service end as service
        from chosen o
        cross join lateral (
          select max(q.stars) filter (where q.part = 'coffee') as coffee,
                 max(q.stars) filter (where q.part = 'atmosphere') as atmosphere,
                 max(q.stars) filter (where q.part = 'service') as service
            from (select t.part, greatest(1, least(5, round(o.stars
                           + 1.2 * (private.sample_rand(p_seed, 'review/' || t.part || '/' || o.cafe_id) - 0.5)
                           + 1.6 * (private.sample_rand(p_seed, 'review/' || t.part || '/' || o.key) - 0.5))))::integer as stars
                    from unnest(array['coffee', 'atmosphere', 'service']) t(part)) q) k
    ), counted as (
      -- nth: so that no two reviews of a café say the same.
      select p.*, row_number() over (partition by p.cafe_id, p.band, p.says order by p.place)::integer as nth,
             row_number() over (partition by p.cafe_id, p.band > 1, p.says order by p.place)::integer as nth_more
        from parted p
    )
    insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, coffee, atmosphere,
                                service, tags, body, created_at, edited_at)
    select private.sample_uuid('review/' || o.key), o.cafe_id, o.user_id, v.id, v.created_at,
           o.stars, o.coffee, o.atmosphere, o.service, g.tags,
           case when o.says and o.nth <= 10 then
             c_text[o.band * 10 + 1 + (o.nth + floor(private.sample_rand(p_seed, 'review/start/' || o.cafe_id) * 10)::integer) % 10]
             || case when o.nth_more <= 6 and private.sample_rand(p_seed, 'review/more/' || o.key) < 0.45
                     then ' ' || c_more[(case when o.band > 1 then 6 else 0 end) + 1
                       + (o.nth_more + floor(private.sample_rand(p_seed, 'review/next/' || o.cafe_id) * 6)::integer) % 6]
                     else '' end
           else '' end,
           o.at, o.at
      from counted o
      -- The latest visit when it was written, as post_review takes it.
      cross join lateral (select x.id, x.created_at from visited x
                           where x.cafe_id = o.cafe_id and x.user_id = o.user_id and x.created_at <= o.at
                           order by x.created_at desc, x.id limit 1) v
      cross join lateral (
        select coalesce(array_agg(x.tag order by x.place), '{}') as tags
          from (select t.tag, row_number() over (order by
                         0.6 * private.sample_rand(p_seed, 'review/tag/' || t.tag || '/' || o.cafe_id)
                         + 0.4 * private.sample_rand(p_seed, 'review/tag/' || t.tag || '/' || o.key), t.tag) as place
                  from unnest(private.review_tags()) t(tag)
                 where case t.tag when 'Friendly staff' then coalesce(o.service, o.stars) >= 4
                                  when 'Good value' then o.stars >= 3
                                  when 'Quiet' then o.quiet
                                  when 'Busy at night' then not o.quiet
                                  else true end) x
         where x.place <= floor(private.sample_rand(p_seed, 'review/tags/' || o.key) * 4)) g;
    get diagnostics v_added = row_count;

    insert into public.review_replies (review_id, body, replied_by, created_at, edited_at)
    select t.id, c_reply[(case when t.low then 6 else 0 end) + t.nth], t.owner, t.at, t.at
      from (
        select r.id, r.stars <= 3 as low, f.user_id as owner,
               date_trunc('second', r.created_at + interval '1 hour'
                 + private.sample_rand(p_seed, 'reply/after/' || r.id) * interval '30 hours') as at,
               row_number() over (partition by r.cafe_id, r.stars <= 3
                 order by private.sample_rand(p_seed, 'reply/order/' || r.id), r.id)::integer as nth
          from public.reviews r
          join private.sample_rows s on s.kind = 'user' and s.id = r.user_id
          join private.sample_rows k on k.kind = 'cafe' and k.id = r.cafe_id
          join public.cafe_staff f on f.cafe_id = r.cafe_id and f.role = 'owner' and f.removed_at is null
          join private.sample_rows x on x.kind = 'staff' and x.id = f.id
         where r.body <> ''
           and private.sample_rand(p_seed, 'reply/' || r.id) < case when r.stars <= 3 then 0.5 else 0.15 end
      ) t
     where t.nth <= 6 and t.at < now();
  end if;

  return (
    with mine as (
      select r.id, r.cafe_id, r.body from public.reviews r
        join private.sample_rows s on s.kind = 'user' and s.id = r.user_id
    )
    select jsonb_build_object(
      'visits_added', v_visits,
      'added', v_added,
      'reviews', (select count(*) from mine),
      'with_text', (select count(*) from mine where mine.body <> ''),
      'replies', (select count(*) from public.review_replies y where y.review_id in (select mine.id from mine)),
      'cafes_ranked', (select count(*) from public.cafe_scores c join private.sample_rows s on s.kind = 'cafe' and s.id = c.cafe_id
                        where c.reviews >= 5),
      'cafes_new', (select count(*) from private.sample_rows s where s.kind = 'cafe' and not exists (
                      select 1 from public.cafe_scores c where c.cafe_id = s.id and c.reviews >= 5))));
end;
$$;

-- ---------------------------------------------------------------------------
-- PINs
-- ---------------------------------------------------------------------------

-- 0000 for every sample staff member, so that any sample café's counter can be tried (the owner's
-- choice for test databases). Hashed as public.set_staff_pin does it. Returns how many it changed.
create function private.sample_pins()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_changed integer;
begin
  perform private.sample_ready(1);
  insert into private.staff_pins as p (cafe_staff_id, pin_hash)
  select s.id, extensions.crypt('0000', extensions.gen_salt('bf'))
    from private.sample_rows s
    join public.cafe_staff f on f.id = s.id
    left join private.staff_pins o on o.cafe_staff_id = s.id
   where s.kind = 'staff'
     and (o.pin_hash is null or o.pin_hash <> extensions.crypt('0000', o.pin_hash))
  on conflict (cafe_staff_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  get diagnostics v_changed = row_count;
  return v_changed;
end;
$$;

-- ---------------------------------------------------------------------------
-- The history of a test account: its challenges and its place in a season the loader closed
-- ---------------------------------------------------------------------------

-- Takes back everything a person has in some challenges. Only from inside a trigger, like every
-- delete from the ledger.
create function private.sample_forget_challenges(p_user_id uuid, p_challenges uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_rows bigint[];
begin
  select array_agg(x.id) into v_rows
    from public.xp_ledger x
   where x.user_id = p_user_id and x.source = 'challenge'
     and split_part(x.source_id, ':', 1) = any (p_challenges::text[]);
  delete from public.xp_ledger x
   where x.user_id = p_user_id
     and (x.id = any (v_rows) or (x.source = 'undo' and x.source_id = any (v_rows::text[])));
  delete from public.challenge_progress p where p.user_id = p_user_id and p.challenge_id = any (p_challenges);
end;
$$;

-- As in 20261222250000_sample_adopt.sql, and now with challenges and closed seasons. A challenge is
-- counted again from the visits the person made themselves; one that was made after the last of those
-- had not counted them yet, so it goes back to no progress.
create or replace function private.sample_adoption_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brands uuid[];
  v_seasons uuid[];
  v_season record;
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
  perform private.sample_forget_challenges(old.user_id,
    array(select h.id from public.challenges h where h.season_id = any (v_seasons)));
  delete from public.xp_ledger x where x.visit_id = any (old.visits);
  delete from public.event_attendance a where a.visit_id = any (old.visits);
  delete from public.rewards w where w.visit_id = any (old.visits);
  delete from public.visits v where v.id = any (old.visits);
  delete from public.event_rsvps r where r.user_id = old.user_id and r.event_id = any (old.events);
  delete from public.community_members m where m.user_id = old.user_id and m.community_id = any (old.communities);

  for v_season in
    select s.city, greatest(s.starts_at, least(now(), s.ends_at - interval '1 second')) as at
      from public.seasons s where s.id = any (v_seasons) order by s.starts_at, s.city
  loop
    perform private.update_challenges(old.user_id, v_season.city, v_season.at);
  end loop;
  perform private.sample_forget_challenges(old.user_id, array(
    select h.id from public.challenges h
     where h.season_id = any (v_seasons)
       and not exists (select 1 from public.visits v
                        where v.user_id = old.user_id and v.undone_at is null and v.created_at > h.created_at)));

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

  perform private.sample_reclose(v_seasons);
  return null;
end;
$$;

-- A history can reach back into a season the loader has closed; the account then takes its place
-- there. A trigger, so that sample_adopt stays as it is.
create function private.sample_adoption_added()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.sample_reclose(array(
    select distinct x.season_id from public.xp_ledger x where x.visit_id = any (new.visits)));
  return null;
end;
$$;

create trigger sample_adoptions_added
  after insert on private.sample_adoptions
  for each row execute function private.sample_adoption_added();

-- ---------------------------------------------------------------------------
-- Unload and load
-- ---------------------------------------------------------------------------

-- As in 20261222190000_sample_data.sql, with challenges, the seasons the loader closed, and flags
-- that name a café but nobody (a burst of reviews). A challenge a real account has moved in stays.
create or replace function private.sample_unload()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_kept jsonb := '{}'::jsonb;
  v_used boolean;
  v_closed uuid[];
  r record;
begin
  perform private.sample_guard();
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));

  -- Open the seasons again; the sample ones go below. This first delete also takes the histories of
  -- test accounts away (trigger sample_rows_unadopt).
  with gone as (
    delete from private.sample_rows s where s.kind = 'closed' returning s.id
  )
  select array_agg(gone.id) into v_closed from gone;
  delete from public.season_results o where o.season_id = any (v_closed);
  update public.seasons s set closed_at = null, people = null, top_xp = null where s.id = any (v_closed);

  -- Staff rows outlive their person here, because a real visit may name them. Owners need an
  -- account, so an owner row is a barista until its café goes or the next load.
  update public.cafe_staff f set user_id = null, role = 'barista'
   where f.user_id in (select s.id from private.sample_rows s where s.kind = 'user');
  -- Flags and card messages do not go with an account by themselves.
  delete from public.flags f
   where f.user_id in (select s.id from private.sample_rows s where s.kind = 'user')
      or (f.user_id is null and f.cafe_id in (select s.id from private.sample_rows s where s.kind = 'cafe'));
  delete from private.card_invites i
   where i.phone in (select u.phone from public.users u join private.sample_rows s on s.kind = 'user' and s.id = u.id);
  -- In one go, so that the scores are worked out once.
  delete from public.reviews o where o.user_id in (select s.id from private.sample_rows s where s.kind = 'user');
  -- Everything else a person has goes with the account, the ledgers included. What is left on
  -- the rows below belongs to real accounts.
  delete from auth.users a where a.id in (select s.id from private.sample_rows s where s.kind = 'user');
  delete from private.sample_rows s where s.kind = 'user';

  for r in
    select s.kind, s.id from private.sample_rows s where s.kind <> 'staff'
     order by array_position(array['event', 'community', 'cafe', 'brand', 'challenge', 'season'], s.kind), s.n, s.id
  loop
    -- Rows that a delete would silently take along. The rest stop the delete by foreign key.
    v_used := case r.kind
      when 'event' then exists (select 1 from public.event_rsvps x where x.event_id = r.id)
        or exists (select 1 from public.visits v where v.event_id = r.id)
      when 'community' then exists (select 1 from public.community_members m where m.community_id = r.id)
        or exists (select 1 from public.community_roles x where x.community_id = r.id)
      when 'cafe' then exists (select 1 from public.counter_devices d where d.cafe_id = r.id)
        or exists (select 1 from public.cafe_staff f where f.cafe_id = r.id
                      and f.id not in (select s.id from private.sample_rows s where s.kind = 'staff'))
      when 'brand' then exists (select 1 from private.card_invites i where i.brand_id = r.id)
      else false end;
    if not v_used then
      begin
        case r.kind
          when 'event' then delete from public.events x where x.id = r.id;
          when 'community' then delete from public.communities x where x.id = r.id;
          when 'cafe' then delete from public.cafes x where x.id = r.id;
          when 'brand' then delete from public.brands x where x.id = r.id;
          when 'challenge' then delete from public.challenges x where x.id = r.id;
          when 'season' then delete from public.seasons x where x.id = r.id;
        end case;
        delete from private.sample_rows s where s.kind = r.kind and s.id = r.id;
      exception when foreign_key_violation then
        v_used := true;
      end;
    end if;
    if v_used then
      v_kept := v_kept || jsonb_build_object(r.kind, coalesce((v_kept ->> r.kind)::integer, 0) + 1);
    end if;
  end loop;
  delete from private.sample_rows s
   where s.kind = 'staff' and not exists (select 1 from public.cafe_staff f where f.id = s.id);

  return jsonb_build_object('kept', v_kept);
end;
$$;

-- As in 20261222260000_sample_cafe_looks.sql, with the four calls after sample_dress_cafes.
create or replace function private.sample_load(p_cafes jsonb, p_communities jsonb, p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_unloaded jsonb;
begin
  perform private.sample_guard();
  if jsonb_typeof(p_cafes) is distinct from 'array' or jsonb_typeof(p_communities) is distinct from 'array'
     or p_seed is null then
    raise exception 'give a list of cafés, a list of communities and a seed number' using errcode = '22023';
  end if;
  if jsonb_array_length(p_cafes) not between 1 and 100 or jsonb_array_length(p_communities) > 30 then
    raise exception 'give 1 to 100 cafés and at most 30 communities' using errcode = '22023';
  end if;

  v_unloaded := private.sample_unload();

  -- A later job adds its section here, in a function of its own (supabase/README.md).
  perform private.sample_cafes(p_cafes, p_seed);
  perform private.sample_people(p_seed);
  perform private.sample_history(p_seed);
  perform private.sample_communities(p_communities, p_seed);
  perform private.sample_attendance(p_seed);
  perform private.sample_dress_cafes(p_seed);
  perform private.sample_pins();
  perform private.sample_season(p_seed);
  perform private.sample_challenges(p_seed);
  perform private.sample_reviews(p_seed);

  return (
    with mine as (select s.id from private.sample_rows s where s.kind = 'user')
    select jsonb_build_object(
      'people', (select count(*) from mine),
      'visits', (select count(*) from public.visits v where v.user_id in (select id from mine)),
      'drinks', (select sum(v.drinks) from public.visits v where v.user_id in (select id from mine)),
      'cards', (select count(*) from public.cards c where c.user_id in (select id from mine)),
      'rewards', (select count(*) from public.rewards w where w.user_id in (select id from mine)),
      'rewards_redeemed', (select count(w.redeemed_at) from public.rewards w where w.user_id in (select id from mine)),
      'xp', (select sum(x.delta) from public.xp_ledger x where x.user_id in (select id from mine)),
      'members', (select count(*) from public.community_members m where m.user_id in (select id from mine)),
      'going', (select count(*) from public.event_rsvps x where x.status = 'going' and x.user_id in (select id from mine)),
      'attended', (select count(*) from public.event_attendance a where a.user_id in (select id from mine)),
      'reviews', (select count(*) from public.reviews r where r.user_id in (select id from mine)),
      'challenges_finished', (select count(p.completed_at) from public.challenge_progress p where p.user_id in (select id from mine)),
      'kept_from_before', v_unloaded -> 'kept')
    || (select jsonb_object_agg(t.kind, t.total)
          from (select s.kind, count(*) as total from private.sample_rows s where s.kind <> 'user' group by s.kind) t)
  );
end;
$$;

-- The owner of the database only.
revoke all on function private.sample_ready(integer) from public, anon, authenticated;
revoke all on function private.sample_season_at(text, timestamptz) from public, anon, authenticated;
revoke all on function private.sample_extra_visit(integer, text, uuid, uuid, timestamptz, timestamptz)
  from public, anon, authenticated;
revoke all on function private.sample_fill(integer, timestamptz) from public, anon, authenticated;
revoke all on function private.sample_reclose(uuid[]) from public, anon, authenticated;
revoke all on function private.sample_season(integer) from public, anon, authenticated;
revoke all on function private.sample_challenges(integer) from public, anon, authenticated;
revoke all on function private.sample_reviews(integer) from public, anon, authenticated;
revoke all on function private.sample_pins() from public, anon, authenticated;
revoke all on function private.sample_forget_challenges(uuid, uuid[]) from public, anon, authenticated;
revoke all on function private.sample_adoption_added() from public, anon, authenticated;
