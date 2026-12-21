-- C1: a sample world for the test database (D105). private.sample_load builds cafés, people, two
-- months of visits with everything they earn, and communities with events and attendance, from two lists of
-- places given as JSON; private.sample_unload takes it away again. See "Sample data" in
-- supabase/README.md.
--
-- The lists hold real names, so they are never in this repository: they are arguments of the call.
--
-- Both functions refuse to run unless private.test_database has its row. No migration and no seed
-- adds that row; it is added by hand, once, on a test database only. No app role can call anything
-- here. A change to a visit's rules in private.record_visit_core belongs in private.sample_visit
-- too; test 20 compares the two.

-- ---------------------------------------------------------------------------
-- The mark, and the record of what the loader made.
-- ---------------------------------------------------------------------------
create table private.test_database (
  is_test boolean primary key default true check (is_test),
  marked_at timestamptz not null default now()
);

comment on table private.test_database is
  'One row, added by hand, marks a database as a test database. Never add it on production.';

-- The rows that do not hang from a sample person. Visits, cards, ledgers, rewards, memberships
-- and RSVPs go with the person's account, so they are not listed.
create table private.sample_rows (
  kind text not null check (kind in ('user', 'brand', 'cafe', 'staff', 'community', 'event', 'season')),
  id uuid not null,
  -- The row's place in its kind. Cafés are numbered from the busiest to the quietest.
  n integer not null,
  primary key (kind, id)
);

alter table private.test_database enable row level security;
alter table private.sample_rows enable row level security;
revoke all on table private.test_database, private.sample_rows from public, anon, authenticated;

create or replace function private.sample_guard()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from private.test_database) then
    raise exception 'this database is not marked as a test database' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers. Every choice comes from the seed number and a key, never from random(), so the same
-- lists and seed give the same world.
-- ---------------------------------------------------------------------------

-- 0 up to, not including, 1.
create or replace function private.sample_rand(p_seed integer, p_key text)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select ('x' || substr(md5(p_seed::text || '/' || p_key), 1, 8))::bit(32)::bigint / 4294967296.0::double precision
$$;

create or replace function private.sample_uuid(p_key text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select overlay(overlay(md5('commotion sample/' || p_key) placing '4' from 13) placing '8' from 17)::uuid
$$;

-- An invented name for 1 to 799, each different.
create or replace function private.sample_name(p_seed integer, p_n integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array[
      'Ahsan', 'Aiman', 'Bilal', 'Amna', 'Danish', 'Anum', 'Faizan', 'Areeba', 'Haris', 'Bushra',
      'Junaid', 'Fariha', 'Kashif', 'Hafsa', 'Moiz', 'Iqra', 'Nabeel', 'Javeria', 'Osama', 'Kiran',
      'Rehan', 'Laiba', 'Saad', 'Maham', 'Shahzaib', 'Mehwish', 'Talha', 'Noor', 'Usman', 'Rabia',
      'Waleed', 'Sadia', 'Yasir', 'Sana', 'Zain', 'Tooba', 'Hamza', 'Warda', 'Adeel', 'Zainab'
    ])[i % 40 + 1] || ' ' || (array[
      'Rafiq', 'Saleem', 'Aslam', 'Siddiq', 'Bashir', 'Yaqoob', 'Waheed', 'Tufail', 'Sarwar', 'Ikram',
      'Nazir', 'Shafiq', 'Niaz', 'Farooqi', 'Ghafoor', 'Sattar', 'Majeed', 'Rasheed', 'Zaman', 'Inayat'
    ])[i / 40 + 1]
    from (select ((p_n::bigint * 137 + abs(p_seed::bigint)) % 800)::integer as i) t
$$;

-- The place in p_weights that p_r (0 to 1) falls on.
create or replace function private.sample_pick(p_r double precision, p_weights double precision[])
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(min(s.i) filter (where s.upto > p_r * s.total), 1)::integer
    from (select w.i, sum(w.w) over (order by w.i) as upto, sum(w.w) over () as total
            from unnest(p_weights) with ordinality w(w, i)) s
$$;

-- Weekly hours from OpenStreetMap's text when every part is as simple as "Mo-Fr 08:00-23:00";
-- otherwise a plain invented week.
create or replace function private.sample_hours(p_raw text, p_seed integer, p_key text)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  c_osm constant text[] := array['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  c_days constant text[] := array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  v_week jsonb := '{"mon": [], "tue": [], "wed": [], "thu": [], "fri": [], "sat": [], "sun": []}';
  v_part text;
  v_m text[];
  v_first integer;
  v_last integer;
  v_open text;
  v_close text;
  v_late text;
begin
  if btrim(coalesce(p_raw, '')) <> '' then
    foreach v_part in array regexp_split_to_array(btrim(p_raw, ' ;'), '\s*;\s*') loop
      v_m := regexp_match(v_part,
        '^(?:(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))? )?([01][0-9]:[0-5][0-9]|2[0-3]:[0-5][0-9])-([01][0-9]:[0-5][0-9]|2[0-4]:[0-5][0-9])$');
      exit when v_m is null;
      v_first := coalesce(array_position(c_osm, v_m[1]), 1);
      v_last := case when v_m[1] is null then 7 else array_position(c_osm, coalesce(v_m[2], v_m[1])) end;
      if v_last < v_first then
        v_last := v_last + 7;
      end if;
      for d in v_first..v_last loop
        v_week := jsonb_set(v_week, array[c_days[(d - 1) % 7 + 1]],
          jsonb_build_array(jsonb_build_array(v_m[3], v_m[4])));
      end loop;
    end loop;
    if v_m is not null then
      return v_week;
    end if;
  end if;

  case floor(private.sample_rand(p_seed, 'hours/' || p_key) * 4)::integer
    when 0 then v_open := '08:00'; v_close := '23:00'; v_late := '00:00';
    when 1 then v_open := '10:00'; v_close := '23:00'; v_late := '00:00';
    when 2 then v_open := '12:00'; v_close := '00:00'; v_late := '01:00';
    else v_open := '09:00'; v_close := '22:00'; v_late := '23:00';
  end case;
  select jsonb_object_agg(d, jsonb_build_array(jsonb_build_array(v_open,
           case when d in ('fri', 'sat') then v_late else v_close end)))
    into v_week from unnest(c_days) d;
  return v_week;
end;
$$;

-- Opening and closing that day in minutes from midnight; closing is above 1440 when it is past
-- midnight. Null when closed all day.
create or replace function private.sample_day_hours(p_hours jsonb, p_day date)
returns integer[]
language sql
immutable
set search_path = ''
as $$
  select array[t.o, case when t.c <= t.o then t.c + 1440 else t.c end]
    from (select substr(h.h ->> 0, 1, 2)::integer * 60 + substr(h.h ->> 0, 4, 2)::integer as o,
                 substr(h.h ->> 1, 1, 2)::integer * 60 + substr(h.h ->> 1, 4, 2)::integer as c
            from (select p_hours -> ((array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
                    [extract(isodow from p_day)::integer]) -> 0 as h) h
           where h.h is not null) t
$$;

create or replace function private.sample_at(p_day date, p_minutes double precision)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select date_trunc('second', p_day::timestamp + p_minutes * interval '1 minute') at time zone 'Asia/Karachi'
$$;

-- ---------------------------------------------------------------------------
-- One visit at a moment in the past, by the rules of private.record_visit_core, which can only
-- write at now(). Visits must be written in time order for each customer.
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
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp, p_at)
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp, reached_at = excluded.reached_at;
  end if;

  if p_drinks > 10 then
    insert into public.flags (id, kind, cafe_id, user_id, staff_id, visit_id, detail, created_at)
    values (private.sample_uuid('flag/' || p_visit_id), 'large_order', p_cafe.id, p_user_id, p_staff_id,
            p_visit_id, jsonb_build_object('drinks', p_drinks), p_at);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The sections, in the order sample_load runs them. A row kept from an earlier load because a
-- real account uses it (see sample_unload) is taken up again as it is.
-- ---------------------------------------------------------------------------

-- Brands and cafés. The quietest fifth joined 20 days ago, the rest over three months ago.
create or replace function private.sample_cafes(p_cafes jsonb, p_seed integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_count integer := jsonb_array_length(p_cafes);
begin
  insert into public.brands (id, name, card_slots, reward_text, created_at)
  select b.id, b.name, b.slots, b.slots || ' punches = 1 free drink', now() - interval '210 days'
    from (select distinct on (t.id) t.id, t.name,
                 (array[6, 6, 7, 8, 8, 8, 9, 10, 10, 12])
                   [1 + floor(private.sample_rand(p_seed, 'slots/' || t.id) * 10)::integer] as slots
            from (select btrim(coalesce(nullif(btrim(e.e ->> 'brand'), ''), e.e ->> 'name')) as name, e.i,
                         private.sample_uuid('brand/' || lower(btrim(coalesce(nullif(btrim(e.e ->> 'brand'), ''), e.e ->> 'name')))) as id
                    from jsonb_array_elements(p_cafes) with ordinality e(e, i)) t
           order by t.id, t.i) b
  on conflict (id) do nothing;

  with listed as (
    select e.e, private.sample_uuid('cafe/' || (e.e ->> 'osm_type') || '/' || (e.e ->> 'osm_id')) as id,
           private.sample_uuid('brand/' || lower(btrim(coalesce(nullif(btrim(e.e ->> 'brand'), ''), e.e ->> 'name')))) as brand_id
      from jsonb_array_elements(p_cafes) e(e)
  ), ranked as (
    select l.*, row_number() over (order by private.sample_rand(p_seed, 'rank/' || l.id), l.id)::integer as n
      from listed l
  ), noted as (
    insert into private.sample_rows (kind, id, n)
    select 'brand', b.brand_id, row_number() over (order by min(b.n))::integer from ranked b group by b.brand_id
    union all
    select 'cafe', r.id, r.n from ranked r
    on conflict (kind, id) do update set n = excluded.n
  )
  insert into public.cafes (id, brand_id, name, location, area, hours, status, created_at)
  select r.id, r.brand_id, btrim(r.e ->> 'name'),
         extensions.st_point((r.e ->> 'lon')::double precision, (r.e ->> 'lat')::double precision, 4326)::extensions.geography,
         btrim(r.e ->> 'area'), private.sample_hours(r.e ->> 'opening_hours', p_seed, r.id::text), 'live',
         now() - case when r.n > v_count - v_count / 5 then interval '20 days'
                      else interval '100 days' + private.sample_rand(p_seed, 'opened/' || r.id) * interval '100 days' end
    from ranked r
  on conflict (id) do nothing;
end;
$$;

-- People: 150 customers (n 1 to 150) and one owner for each brand (151 and up). Phone numbers are
-- +92 399 and seven digits, which no operator has been given. Then each café's staff: the owner
-- and two or three baristas. At every fourth brand one barista is also a customer (n 21 and up).
create or replace function private.sample_people(p_seed integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_people integer := 150 + (select count(*) from private.sample_rows s where s.kind = 'brand');
begin
  insert into private.sample_rows (kind, id, n)
  select 'user', private.sample_uuid('user/' || i), i from generate_series(1, v_people) i;

  -- The sign-up trigger makes public.users. The token columns are '' as in seed.sql.
  insert into auth.users (
    instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token
  )
  select '00000000-0000-0000-0000-000000000000', s.id, 'authenticated', 'authenticated',
         '92399' || lpad(s.n::text, 7, '0'), now(), now(), now(),
         '{"provider": "phone", "providers": ["phone"]}', '{}', '', '', '', '', '', '', '', ''
    from private.sample_rows s where s.kind = 'user';

  update public.users u
     set display_name = private.sample_name(p_seed, s.n),
         show_name = private.sample_rand(p_seed, 'show/' || s.n) < 0.25,
         show_name_asked = private.sample_rand(p_seed, 'show/' || s.n) < 0.6,
         hidden_from_boards = private.sample_rand(p_seed, 'hidden/' || s.n) < 0.05
    from private.sample_rows s
   where s.kind = 'user' and s.id = u.id;

  with cafe as (
    select c.id, c.created_at, s.n, b.n as brand_n,
           row_number() over (partition by c.brand_id order by s.n) as branch
      from private.sample_rows s
      join public.cafes c on c.id = s.id
      join private.sample_rows b on b.kind = 'brand' and b.id = c.brand_id
     where s.kind = 'cafe'
  ), post as (
    select c.*, j, case when j = 0 then 150 + c.brand_n
                        when j = 1 and c.branch = 1 and c.brand_n % 4 = 1 then 20 + c.brand_n end as person
      from cafe c
      cross join generate_series(0, 3) j
     where j < 3 or private.sample_rand(p_seed, 'third/' || c.id) < 0.5
  )
  insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, created_at)
  select private.sample_uuid('staff/' || p.id || '/' || p.j), p.id,
         case when p.person is not null then private.sample_uuid('user/' || p.person) end,
         private.sample_name(p_seed, coalesce(p.person, 400 + p.n * 3 + p.j)),
         (case when p.j = 0 then 'owner' else 'barista' end)::public.staff_role, p.created_at
    from post p
  on conflict (id) do update
    set user_id = excluded.user_id, role = excluded.role, display_name = excluded.display_name;

  insert into private.sample_rows (kind, id, n)
  select 'staff', t.id, c.n * 4 + t.j
    from private.sample_rows c
    cross join lateral (select j, private.sample_uuid('staff/' || c.id || '/' || j) as id
                          from generate_series(0, 3) j) t
   where c.kind = 'cafe' and exists (select 1 from public.cafe_staff s where s.id = t.id)
  on conflict (kind, id) do nothing;

  -- A random PIN nobody knows. The team sets a real one for any café it wants to use.
  insert into private.staff_pins (cafe_staff_id, pin_hash)
  select s.id, extensions.crypt(
           lpad((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::integer % 10000)::text, 4, '0'),
           extensions.gen_salt('bf'))
    from private.sample_rows s where s.kind = 'staff'
  on conflict (cafe_staff_id) do nothing;
end;
$$;

-- Sixty days of visits up to now, with punches, rewards, redemptions and XP.
-- Customers 1 to 18 are regulars, with one day of three check-ins at the same café; 19 to 68 come
-- now and then, 69 to 135 a few times, 136 to 150 never; every other owner is seen at other cafés.
-- Customers 1 to 8 also filled a card 84 to 98 days ago and never used the reward: six of those
-- are about to expire and two have expired.
create or replace function private.sample_history(p_seed integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_cafes uuid[];
  v_weights double precision[];
  v_old integer;
  v_seasons uuid[];
  v_cafe public.cafes;
  v_brand public.brands;
  v_staff uuid;
  v_reward uuid;
  r record;
begin
  select coalesce(array_agg(s.id), '{}') into v_seasons from public.seasons s;
  select array_agg(s.id order by s.n),
         array_agg(case when s.n > t.total - t.total / 5 then 0.01 else 1 / power(s.n, 0.8) end order by s.n),
         max(t.total - t.total / 5)
    into v_cafes, v_weights, v_old
    from private.sample_rows s
    cross join (select count(*)::integer as total from private.sample_rows c where c.kind = 'cafe') t
   where s.kind = 'cafe';

  -- The seasons, with ids that repeat; season_for would give them random ones.
  insert into public.seasons (id, city, starts_at, ends_at)
  select private.sample_uuid('season/' || t.city || '/' || m::date), t.city,
         m at time zone 'Asia/Karachi', (m + interval '1 month') at time zone 'Asia/Karachi'
    from (select distinct c.city from public.cafes c where c.id = any (v_cafes)) t
    cross join generate_series(date_trunc('month', v_today - interval '99 days'), v_today::timestamp, interval '1 month') m
  on conflict (city, starts_at) do nothing;

  for r in
    with person as (
      select s.n, s.id, case
          when s.n <= 18 then 18 + floor(private.sample_rand(p_seed, 'often/' || s.n) * 22)::integer
          when s.n <= 68 then 5 + floor(private.sample_rand(p_seed, 'often/' || s.n) * 8)::integer
          when s.n <= 135 then 1 + floor(private.sample_rand(p_seed, 'often/' || s.n) * 4)::integer
          when s.n > 150 and s.n % 2 = 0 then 2
          else 0 end as visits
        from private.sample_rows s where s.kind = 'user'
    ), slot as (
      -- same: visits 1 to 3 of a regular share a café and a day.
      select p.*, k, p.n || '/' || case when p.n <= 18 and k <= 3 then 1 else k end as same
        from person p cross join lateral generate_series(case when p.n <= 8 then 0 else 1 end, p.visits) k
    ), planned as (
      select t.n, t.id, t.k,
             v_cafes[case
               when t.k = 0 then (t.n - 1) % v_old + 1
               when private.sample_rand(p_seed, 'roam/' || t.same) < 0.25
                 then private.sample_pick(private.sample_rand(p_seed, 'cafe/' || t.same), v_weights)
               else private.sample_pick(private.sample_rand(p_seed, 'usual/' || t.n || '/'
                 || floor(private.sample_rand(p_seed, 'which/' || t.same) * (1 + t.n % 3))), v_weights)
             end] as cafe_id,
             v_today - case when t.k > 0 then floor(private.sample_rand(p_seed, 'day/' || t.same) * 60)::integer
                            when t.n <= 6 then 83 + t.n else 90 + t.n end as day,
             (private.sample_rand(p_seed, 'time/' || t.n || '/' || t.k)
               + private.sample_rand(p_seed, 'more/' || t.n || '/' || t.k)) / 2 as part,
             private.sample_rand(p_seed, 'drinks/' || t.n || '/' || t.k) as drinks
        from slot t
    ), timed as (
      select p.*, private.sample_at(p.day, h.h[1] + 5 + p.part * (h.h[2] - h.h[1] - 10)) as at
        from planned p
        join public.cafes c on c.id = p.cafe_id
        cross join lateral (select private.sample_day_hours(c.hours, p.day) as h) h
       where h.h is not null
    )
    select t.* from timed t
      join public.cafes c on c.id = t.cafe_id
     where t.at <= now() and t.at >= c.created_at
     order by t.at, t.n, t.k
  loop
    select c.* into v_cafe from public.cafes c where c.id = r.cafe_id;
    select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

    -- Staff cannot earn at their own brand, and nobody is in two places within 20 minutes.
    continue when private.is_brand_staff(r.id, v_brand.id) or exists (
      select 1 from public.visits v where v.user_id = r.id and v.created_at > r.at - interval '20 minutes');

    -- Whoever of the café's baristas is on that day.
    select s.id into v_staff
      from public.cafe_staff s
      join private.sample_rows x on x.kind = 'staff' and x.id = s.id
     where s.cafe_id = v_cafe.id and s.role = 'barista'
     order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || r.day), s.id
     limit 1;

    -- A waiting reward is often used at the next visit; the same scan then punches the new card.
    if private.sample_rand(p_seed, 'redeem/' || r.n || '/' || r.k) < 0.65 then
      select w.id into v_reward
        from public.rewards w
       where w.user_id = r.id and w.brand_id = v_brand.id and w.redeemed_at is null and w.voided_at is null
         and w.expires_at > r.at and w.created_at > now() - interval '62 days'
       order by w.created_at, w.id
       limit 1;
      if found then
        update public.rewards w
           set redeemed_at = r.at, redeemed_cafe_id = v_cafe.id, redeemed_staff_id = v_staff
         where w.id = v_reward;
      end if;
    end if;

    perform private.sample_visit(
      private.sample_uuid('visit/' || r.n || '/' || r.k), v_cafe, v_brand, v_staff, r.id,
      case when r.k = 0 then v_brand.card_slots
           when r.drinks < 0.62 then 1 when r.drinks < 0.86 then 2 when r.drinks < 0.94 then 3
           when r.drinks < 0.97 then 4 when r.drinks < 0.995 then 6 else 12 end,
      r.at);
  end loop;

  delete from public.seasons s
   where s.id <> all (v_seasons) and not exists (select 1 from public.xp_ledger x where x.season_id = s.id);
  insert into private.sample_rows (kind, id, n)
  select 'season', s.id, row_number() over (order by s.starts_at)::integer
    from public.seasons s where s.id <> all (v_seasons)
  on conflict (kind, id) do nothing;

  -- An account starts minutes before the person's first visit, and before any job at a café.
  update public.users u
     set created_at = least(
           coalesce((select min(v.created_at) - interval '5 minutes' from public.visits v where v.user_id = u.id),
                    now() - private.sample_rand(p_seed, 'joined/' || s.n) * interval '60 days'),
           (select min(f.created_at) from public.cafe_staff f where f.user_id = u.id))
    from private.sample_rows s
   where s.kind = 'user' and s.id = u.id;
  update auth.users a
     set created_at = u.created_at, phone_confirmed_at = u.created_at
    from public.users u, private.sample_rows s
   where s.kind = 'user' and s.id = u.id and a.id = u.id;
end;
$$;

-- Communities, one to three people who run each, their members, and one or two confirmed events
-- in the coming two weeks. The first event of the first community is full.
create or replace function private.sample_communities(p_communities jsonb, p_seed integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_total integer := jsonb_array_length(p_communities);
  v_id uuid;
  v_kind text;
  v_tag text;
  v_slug text;
  v_try text;
  v_hosts uuid[];
  v_days date[];
  v_runners uuid[];
  v_created timestamptz;
  v_share double precision;
  v_event_id uuid;
  v_event public.events;
  v_hours integer[];
  v_start integer;
  v_title text[];
  v_going integer;
  r record;
begin
  for r in select e.e, e.i::integer as i from jsonb_array_elements(p_communities) with ordinality e(e, i) loop
    v_id := private.sample_uuid('community/' || lower(btrim(r.e ->> 'name')));
    v_kind := lower(btrim(r.e ->> 'kind'));
    v_tag := case
      when v_kind ~ 'book|read' then 'Books'
      when v_kind ~ 'run|cycl|walk|hik' then 'Running'
      when v_kind ~ 'poet|open mic' then 'Poetry'
      when v_kind ~ 'writ|speak' then 'Writing'
      else 'Games' end;
    -- The app never says club in its own words.
    v_kind := replace(replace(replace(v_kind, 'book club', 'book circle'), 'run club', 'run crew'), 'club', 'group');
    v_kind := left(upper(left(v_kind, 1)) || substr(v_kind, 2), 40);

    v_slug := btrim(left(regexp_replace(
      translate(lower(r.e ->> 'name'), 'áàâäãéèêëíìîïóòôöõúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
      '[^a-z0-9]+', '-', 'g'), 50), '-');
    if char_length(v_slug) < 3 then
      v_slug := btrim('community-' || v_slug, '-');
    end if;
    v_try := v_slug;
    for j in 2..99 loop
      exit when not exists (select 1 from public.communities c where c.slug = v_try and c.id <> v_id);
      v_try := v_slug || '-' || j;
    end loop;

    -- A day and a host for each event: one of the busier cafés, open from 6 to 9 that evening if
    -- there is one.
    select array_agg(d.day order by d.j), array_agg(h.id order by d.j) into v_days, v_hosts
      from (select j, v_today + 1 + floor(private.sample_rand(p_seed, 'event/' || r.i || '/' || j) * 13)::integer as day
              from generate_series(1, case when private.sample_rand(p_seed, 'events/' || r.i) < 0.6 then 2 else 1 end) j) d
      cross join lateral (
        select c.id
          from private.sample_rows s
          join public.cafes c on c.id = s.id
         where s.kind = 'cafe'
         order by coalesce((private.sample_day_hours(c.hours, d.day))[1] <= 1080
                       and (private.sample_day_hours(c.hours, d.day))[2] >= 1260, false) desc,
                  private.sample_rand(p_seed, 'host/' || r.i || '/' || d.j || '/' || s.n) * s.n, s.n
         limit 1) h;

    -- Different people run each community.
    select array_agg(t.id order by t.x) into v_runners
      from (select s.id, private.sample_rand(p_seed, 'runs/' || r.i || '/' || s.n) as x
              from private.sample_rows s
             where s.kind = 'user' and s.n between 19 and 135 and s.n % v_total = r.i - 1
             order by x, s.n
             limit least(1 + floor(private.sample_rand(p_seed, 'runners/' || r.i) * 3)::integer,
                         3 - (select count(*)::integer from public.community_roles x where x.community_id = v_id))) t;
    v_runners := coalesce(v_runners, '{}');

    select least(now(), greatest(now() - interval '70 days', max(u.created_at) + interval '1 hour')) into v_created
      from public.users u where u.id = any (v_runners);

    insert into public.communities (id, name, slug, kind, tag, area, often, about, created_at)
    select v_id, left(btrim(r.e ->> 'name'), 60), v_try, v_kind, v_tag, c.area,
           (array['Every week', 'Every second week', 'Once a month'])
             [1 + floor(private.sample_rand(p_seed, 'rhythm/' || r.i) * 3)::integer],
           left(coalesce(r.e ->> 'about', ''), 400), v_created
      from public.cafes c where c.id = v_hosts[1]
    on conflict (id) do nothing;
    insert into private.sample_rows (kind, id, n) values ('community', v_id, r.i)
    on conflict (kind, id) do update set n = excluded.n;
    select c.created_at into v_created from public.communities c where c.id = v_id;

    update public.users u set show_name = true, show_name_asked = true where u.id = any (v_runners);
    insert into public.community_roles (community_id, user_id, role, display_name, created_at)
    select v_id, u.id, (case when t.i = 1 then 'organiser' else 'co-host' end)::public.community_role,
           u.display_name, greatest(v_created, u.created_at)
      from unnest(v_runners) with ordinality t(id, i)
      join public.users u on u.id = t.id;

    v_share := 0.06 + 0.4 * power(private.sample_rand(p_seed, 'size/' || r.i), 1.5);
    insert into public.community_members (community_id, user_id, created_at)
    select v_id, u.id, greatest(v_created, u.created_at) + (now() - greatest(v_created, u.created_at))
             * case when u.id = any (v_runners) then 0
                    else private.sample_rand(p_seed, 'since/' || r.i || '/' || s.n) end
      from private.sample_rows s
      join public.users u on u.id = s.id
     where s.kind = 'user' and s.n <= 150
       and (u.id = any (v_runners) or private.sample_rand(p_seed, 'member/' || r.i || '/' || s.n) < v_share);

    for j in 1..cardinality(v_hosts) loop
      v_event_id := private.sample_uuid('event/' || v_id || '/' || j);
      -- Title, then description, for the first and the second event.
      v_title := (case v_tag
        when 'Books' then array['Book swap evening', 'Bring a book you have finished and take one home.',
                                'One chapter, read aloud', 'We read one chapter together and talk about it.']
        when 'Running' then array['Easy loop, then coffee', 'A relaxed loop from the café, then coffee together.',
                                  'Route planning evening', 'Help pick the routes for next month.']
        when 'Poetry' then array['Poems, read aloud', 'Read one of your own or one you like. Listening is fine too.',
                                 'Open mic evening', 'Five minutes each. Put your name down when you arrive.']
        when 'Writing' then array['Open table for new work', 'Share a page or a short talk and hear what others think.',
                                  'Practice evening', 'Try something out in front of a small, friendly table.']
        else array['Board games evening', 'Games are on the tables. Come alone or bring a friend.',
                   'New faces evening', 'For people who have not been before. We start with introductions.'] end)[j * 2 - 1 : j * 2];
      select private.sample_day_hours(c.hours, v_days[j]) into v_hours from public.cafes c where c.id = v_hosts[j];
      v_hours := coalesce(v_hours, array[600, 1320]);
      v_start := 1080 + 60 * floor(private.sample_rand(p_seed, 'hour/' || r.i || '/' || j) * 2)::integer;
      if v_hours[1] > v_start or v_hours[2] < v_start + 120 then
        v_start := ((v_hours[1] + 59) / 60) * 60;
      end if;

      insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, created_at)
      values (v_event_id, v_id, v_hosts[j], v_title[1], v_title[2],
              private.sample_at(v_days[j], v_start), private.sample_at(v_days[j], v_start + 120),
              case when r.i = 1 and j = 1 then 8
                   else (array[10, 12, 15, 20, 24, 30, 40])
                     [1 + floor(private.sample_rand(p_seed, 'places/' || r.i || '/' || j) * 7)::integer] end,
              'confirmed', greatest(v_created, now() - interval '6 days'))
      on conflict (id) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at;
      insert into private.sample_rows (kind, id, n) values ('event', v_event_id, r.i * 10 + j)
      on conflict (kind, id) do nothing;
      select e.* into v_event from public.events e where e.id = v_event_id;

      -- Members first, then others, nobody at two events at once. Never more than there is room for.
      v_going := v_event.capacity - (select count(*) from public.event_rsvps x
                                      where x.event_id = v_event_id and x.status = 'going');
      if r.i > 1 or j > 1 then
        v_going := least(v_going - 1, floor(v_event.capacity
          * (0.2 + 0.6 * private.sample_rand(p_seed, 'going/' || r.i || '/' || j)))::integer);
      end if;
      insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
      select v_event_id, t.id, (case when t.place <= v_going then 'going' else 'cancelled' end)::public.rsvp_status, t.at, t.at
        from (select u.id, row_number() over (order by (m.user_id is not null) desc,
                       private.sample_rand(p_seed, 'rsvp/' || r.i || '/' || j || '/' || s.n), s.n) as place,
                     greatest(v_event.created_at, u.created_at) + (now() - greatest(v_event.created_at, u.created_at))
                       * private.sample_rand(p_seed, 'said/' || r.i || '/' || j || '/' || s.n) as at
                from private.sample_rows s
                join public.users u on u.id = s.id
                left join public.community_members m on m.community_id = v_id and m.user_id = u.id
               where s.kind = 'user' and s.n <= 150
                 and not exists (
                   select 1 from public.event_rsvps x join public.events o on o.id = x.event_id
                    where x.user_id = u.id and x.status = 'going'
                      and o.starts_at < v_event.ends_at and o.ends_at > v_event.starts_at)) t
       -- One more person said yes and then cancelled, except at the full event.
       where t.place <= greatest(v_going, 0) + case when r.i > 1 or j > 1 then 1 else 0 end;
    end loop;
  end loop;
end;
$$;

-- One event of each community in the last two weeks, at the host of its next one, and the scans of
-- those who came. sample_visit needs time order, so nobody comes who has a later visit already.
-- Runs last.
create or replace function private.sample_attendance(p_seed integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_age integer;
  v_day date;
  v_hours integer[];
  v_start integer;
  v_event_id uuid;
  v_event public.events;
  v_cafe public.cafes;
  v_brand public.brands;
  v_staff uuid;
  v_going integer;
  r record;
  p record;
begin
  for r in
    select m.id, m.tag, m.created_at, s.n, e.cafe_id
      from private.sample_rows s
      join public.communities m on m.id = s.id
      join private.sample_rows x on x.kind = 'event' and x.n = s.n * 10 + 1
      join public.events e on e.id = x.id and e.community_id = m.id
     where s.kind = 'community' and exists (select 1 from public.community_roles o where o.community_id = m.id)
     order by s.n
  loop
    -- At least two days after the community began, on a day the café was open.
    v_age := floor(extract(epoch from now() - r.created_at) / 86400)::integer;
    continue when v_age < 4;
    v_day := v_today - 1 - floor(private.sample_rand(p_seed, 'past/' || r.n) * least(12, v_age - 3))::integer;
    select c.* into v_cafe from public.cafes c where c.id = r.cafe_id;
    select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;
    v_hours := private.sample_day_hours(v_cafe.hours, v_day);
    continue when v_hours is null;
    v_start := 1080;
    if v_hours[1] > v_start or v_hours[2] < v_start + 120 then
      v_start := ((v_hours[1] + 59) / 60) * 60;
    end if;
    continue when private.sample_at(v_day, v_start + 120) >= now();

    v_event_id := private.sample_uuid('event/' || r.id || '/past');
    insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, created_at)
    values (v_event_id, r.id, r.cafe_id,
            case r.tag when 'Books' then 'Quiet reading evening' when 'Running' then 'Short loop, then coffee'
                       when 'Poetry' then 'Favourite poems evening' when 'Writing' then 'Writing together'
                       else 'Card games evening' end,
            'An easy evening at the café. New people are welcome.',
            private.sample_at(v_day, v_start), private.sample_at(v_day, v_start + 120),
            (array[12, 15, 20, 24, 30])[1 + floor(private.sample_rand(p_seed, 'places/past/' || r.n) * 5)::integer],
            'confirmed', greatest(r.created_at, private.sample_at(v_day, v_start) - interval '6 days'))
    on conflict (id) do nothing;
    insert into private.sample_rows (kind, id, n) values ('event', v_event_id, r.n * 10 + 9)
    on conflict (kind, id) do nothing;
    select e.* into v_event from public.events e where e.id = v_event_id;

    -- Who said yes before it began: the people who run it, then members, then others.
    v_going := least(v_event.capacity - 1 - public.going_count(v_event), floor(v_event.capacity
      * (0.5 + 0.4 * private.sample_rand(p_seed, 'going/past/' || r.n)))::integer);
    insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
    select v_event_id, t.id, 'going', t.at, t.at
      from (select u.id, row_number() over (order by (o.user_id is not null) desc, (m.user_id is not null) desc,
                     private.sample_rand(p_seed, 'rsvp/past/' || r.n || '/' || s.n), s.n) as place,
                   greatest(v_event.created_at, u.created_at)
                     + (v_event.starts_at - greatest(v_event.created_at, u.created_at))
                     * private.sample_rand(p_seed, 'said/past/' || r.n || '/' || s.n) as at
              from private.sample_rows s
              join public.users u on u.id = s.id
              left join public.community_members m on m.community_id = r.id and m.user_id = u.id
              left join public.community_roles o on o.community_id = r.id and o.user_id = u.id
             where s.kind = 'user' and s.n <= 150 and u.created_at < v_event.starts_at - interval '1 day'
               and not exists (
                 select 1 from public.event_rsvps x join public.events e on e.id = x.event_id
                  where x.user_id = u.id and x.status = 'going'
                    and e.starts_at < v_event.ends_at and e.ends_at > v_event.starts_at)) t
     where t.place <= v_going;

    -- The season, as in sample_history, if no visit has needed it yet.
    with made as (
      insert into public.seasons (id, city, starts_at, ends_at)
      select private.sample_uuid('season/' || v_cafe.city || '/' || t.m::date), v_cafe.city,
             t.m at time zone 'Asia/Karachi', (t.m + interval '1 month') at time zone 'Asia/Karachi'
        from (select date_trunc('month', v_event.starts_at at time zone 'Asia/Karachi') as m) t
      on conflict (city, starts_at) do nothing
      returning id
    )
    insert into private.sample_rows (kind, id, n) select 'season', made.id, 1 from made;

    select s.id into v_staff
      from public.cafe_staff s
      join private.sample_rows x on x.kind = 'staff' and x.id = s.id
     where s.cafe_id = v_cafe.id and s.role = 'barista'
     order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || v_day), s.id
     limit 1;

    -- Most of them came, scanned from 25 minutes before the start to 45 after it.
    for p in
      select s.id, s.n, private.sample_rand(p_seed, 'round/' || r.n || '/' || s.n) as drinks,
             date_trunc('second', v_event.starts_at
               + (private.sample_rand(p_seed, 'came at/' || r.n || '/' || s.n) * 70 - 25) * interval '1 minute') as at
        from public.event_rsvps x
        join private.sample_rows s on s.kind = 'user' and s.id = x.user_id
       where x.event_id = v_event_id and x.status = 'going'
         and private.sample_rand(p_seed, 'came/' || r.n || '/' || s.n) < 0.85
       order by at, s.n
    loop
      continue when private.is_brand_staff(p.id, v_brand.id) or exists (
        select 1 from public.visits v where v.user_id = p.id and v.created_at > p.at - interval '20 minutes');
      perform private.sample_visit(
        private.sample_uuid('visit/' || v_event_id || '/' || p.n), v_cafe, v_brand, v_staff, p.id,
        case when p.drinks < 0.35 then 0 when p.drinks < 0.85 then 1 else 2 end, p.at, v_event_id);
    end loop;
  end loop;

  -- The app asks about showing your name at the first Going, so everyone here has answered.
  update public.users u set show_name_asked = true
   where not u.show_name_asked
     and u.id in (select s.id from private.sample_rows s where s.kind = 'user')
     and exists (select 1 from public.event_rsvps x where x.user_id = u.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Unload and load.
-- ---------------------------------------------------------------------------

-- Removes what the loader made. Something it made that a real account has since used (a visit at a
-- sample café, a membership, an RSVP, a counter phone) stays, with what it depends on, so the real
-- account loses nothing; it is still on record, and the next load takes it up again. Returns how
-- many rows were kept, by kind.
create or replace function private.sample_unload()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_kept jsonb := '{}'::jsonb;
  v_used boolean;
  r record;
begin
  perform private.sample_guard();
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));

  -- Staff rows outlive their person here, because a real visit may name them. Owners need an
  -- account, so an owner row is a barista until its café goes or the next load.
  update public.cafe_staff f set user_id = null, role = 'barista'
   where f.user_id in (select s.id from private.sample_rows s where s.kind = 'user');
  -- Flags and card messages do not go with an account by themselves.
  delete from public.flags f
   where f.user_id in (select s.id from private.sample_rows s where s.kind = 'user');
  delete from private.card_invites i
   where i.phone in (select u.phone from public.users u join private.sample_rows s on s.kind = 'user' and s.id = u.id);
  -- Everything a person has goes with the account, the ledgers included. What is left on the rows
  -- below belongs to real accounts.
  delete from auth.users a where a.id in (select s.id from private.sample_rows s where s.kind = 'user');
  delete from private.sample_rows s where s.kind = 'user';

  for r in
    select s.kind, s.id from private.sample_rows s where s.kind <> 'staff'
     order by array_position(array['event', 'community', 'cafe', 'brand', 'season'], s.kind), s.n, s.id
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

-- Builds the sample world, taking away an earlier one first. Returns counts of what it made.
--   p_cafes        [{osm_type, osm_id, name, lat, lon, area, brand, opening_hours}], 1 to 100
--   p_communities  [{name, kind, about}], 0 to 30
-- Other keys are ignored.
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
      'kept_from_before', v_unloaded -> 'kept')
    || (select jsonb_object_agg(t.kind, t.total)
          from (select s.kind, count(*) as total from private.sample_rows s where s.kind <> 'user' group by s.kind) t)
  );
end;
$$;

-- The owner of the database only.
revoke all on function private.sample_guard() from public, anon, authenticated;
revoke all on function private.sample_rand(integer, text) from public, anon, authenticated;
revoke all on function private.sample_uuid(text) from public, anon, authenticated;
revoke all on function private.sample_name(integer, integer) from public, anon, authenticated;
revoke all on function private.sample_pick(double precision, double precision[]) from public, anon, authenticated;
revoke all on function private.sample_hours(text, integer, text) from public, anon, authenticated;
revoke all on function private.sample_day_hours(jsonb, date) from public, anon, authenticated;
revoke all on function private.sample_at(date, double precision) from public, anon, authenticated;
revoke all on function private.sample_visit(uuid, public.cafes, public.brands, uuid, uuid, integer, timestamptz, uuid)
  from public, anon, authenticated;
revoke all on function private.sample_cafes(jsonb, integer) from public, anon, authenticated;
revoke all on function private.sample_people(integer) from public, anon, authenticated;
revoke all on function private.sample_history(integer) from public, anon, authenticated;
revoke all on function private.sample_communities(jsonb, integer) from public, anon, authenticated;
revoke all on function private.sample_attendance(integer) from public, anon, authenticated;
revoke all on function private.sample_unload() from public, anon, authenticated;
revoke all on function private.sample_load(jsonb, jsonb, integer) from public, anon, authenticated;
