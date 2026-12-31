-- C1: the sample world. The mark that must be there first; that every generated visit, punch,
-- reward, XP row and RSVP obeys the rules; that loading twice is loading once; and that unloading
-- leaves the database as it was. Every name here is invented.
-- One snapshot for the whole test, as in test 24: the scheduled jobs run in this database too.
begin isolation level repeatable read;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Every row of every table in public and private, and of auth.users, as text. Leaves out only
-- what can never repeat: the running numbers of the ledgers and of the counts by month and day, and the salted
-- PIN hashes.
create function pg_temp.snap() returns table (tbl text, line jsonb) language plpgsql as $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('public', 'private') or (n.nspname, c.relname) = ('auth', 'users'))
  loop
    return query execute format('select %L::text, to_jsonb(x) - %L::text from %I.%I x',
      t.nspname || '.' || t.relname,
      case when t.relname in ('punch_ledger', 'xp_ledger', 'cafe_month_check_ins', 'cafe_day_visits') then 'id' when t.relname = 'staff_pins' then 'pin_hash' else '' end,
      t.nspname, t.relname);
  end loop;
end $$;

create function pg_temp.cafes() returns jsonb language sql as $$
  select '[
    {"osm_type": "node", "osm_id": 1, "name": "Grove Coffee", "lat": 31.5117, "lon": 74.3436, "area": "Gulberg", "brand": "Grove Coffee", "opening_hours": null},
    {"osm_type": "node", "osm_id": 2, "name": "Oakline", "lat": 31.4627, "lon": 74.4071, "area": "DHA", "brand": "Oakline", "opening_hours": "Mo-Su 08:00-00:00"},
    {"osm_type": "way", "osm_id": 2, "name": "Oakline Model Town", "lat": 31.4834, "lon": 74.3256, "area": "Model Town", "brand": "Oakline", "opening_hours": null},
    {"osm_type": "node", "osm_id": 4, "name": "Juniper", "lat": 31.5142, "lon": 74.3489, "area": "Gulberg", "brand": null, "opening_hours": "Mo-Su 16:00-02:00"},
    {"osm_type": "node", "osm_id": 5, "name": "Maple''s Corner", "lat": 31.4700, "lon": 74.2700, "area": "Johar Town", "brand": "Maple''s Corner", "opening_hours": "Mo-Fr 08:00-22:00; Sa-Su 10:00-23:00"},
    {"osm_type": "node", "osm_id": 6, "name": "Lantern", "lat": 31.5600, "lon": 74.3100, "area": "Anarkali", "brand": "Lantern", "opening_hours": "sunrise-sunset"}
  ]'::jsonb
$$;
create function pg_temp.communities() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('name', 'Dog Ear Readers', 'kind', 'book club', 'about', repeat('One short book at a time. ', 30), 'doubtful', true),
    jsonb_build_object('name', 'Slow Mile Crew', 'kind', 'run club', 'about', 'An easy run and a coffee.', 'link', null),
    jsonb_build_object('name', 'Table Eight', 'kind', 'social meetup', 'about', 'A table for new people.'))
$$;
create function pg_temp.load(p_seed integer default 1) returns jsonb language sql as $$
  select private.sample_load(pg_temp.cafes(), pg_temp.communities(), p_seed)
$$;
create function pg_temp.sample(p_kind text) returns setof uuid language sql as $$
  select id from private.sample_rows where kind = p_kind
$$;

-- The parity check: the same three visits through staff_record_visit and through sample_visit, each
-- at an event: 0 drinks, which must not use up a check-in; 2 drinks; and 13 at a third event, which
-- is over the day's limit of 2.
-- This runs first and leaves the test numbers with a history of their own at a seeded café.
insert into auth.users (id, phone)
select ('93000000-0000-4000-8000-00000000000' || n)::uuid, '92300000000' || n from generate_series(1, 3) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.devices (id, user_id, platform)
values ('d9300000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000001', 'android');
insert into private.device_secrets (device_id, totp_secret)
values ('d9300000-0000-4000-8000-000000000001', extensions.gen_random_bytes(20));
insert into public.counter_devices (id, cafe_id)
values ('e9300000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001');
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
values (private.secret_digest('tok-20'), 'e9300000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
        'f0000000-0000-4000-8000-000000000002', now(), now() + interval '12 hours');

insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select ('a9300000-0000-4000-8000-00000000000' || n)::uuid, m.id, 'c0000000-0000-4000-8000-000000000001',
       'Parity evening ' || n, now(), now() + interval '2 hours', 10, 'confirmed'
  from (select id from public.communities order by id limit 1) m, generate_series(1, 3) n;
update public.events set walk_ins = true;

select is(public.staff_record_visit('tok-20', 'caffe1:' || s.device_id || ':'
            || private.totp_code(s.totp_secret, private.code_window(now()) + t.step), t.drinks, t.event_id::uuid) ->> 'status',
          'recorded', 'the counter records a visit of ' || t.drinks)
  from private.device_secrets s, (values (-1, 0, 'a9300000-0000-4000-8000-000000000001'),
    (0, 2, 'a9300000-0000-4000-8000-000000000002'), (1, 13, 'a9300000-0000-4000-8000-000000000003')) t(step, drinks, event_id)
 where s.device_id = 'd9300000-0000-4000-8000-000000000001';
select private.sample_visit(gen_random_uuid(), c, b, 'f0000000-0000-4000-8000-000000000002',
         '93000000-0000-4000-8000-000000000002', t.drinks,
         date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi' + t.hour * interval '1 hour', t.event_id::uuid)
  from public.cafes c join public.brands b on b.id = c.brand_id, (values (9, 0, 'a9300000-0000-4000-8000-000000000001'),
    (12, 2, 'a9300000-0000-4000-8000-000000000002'), (15, 13, 'a9300000-0000-4000-8000-000000000003')) t(hour, drinks, event_id)
 where c.id = 'c0000000-0000-4000-8000-000000000001';

create function pg_temp.earned(p_user uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'punches', (select jsonb_agg(jsonb_build_array(reason, delta) order by id) from public.punch_ledger where user_id = p_user),
    'xp', (select jsonb_agg(jsonb_build_array(source, delta, season_id, city) order by id) from public.xp_ledger where user_id = p_user),
    'event_keys', (select jsonb_agg(replace(source_id, p_user::text, 'me') order by id) from public.xp_ledger where user_id = p_user and source = 'event'),
    'attended', (select jsonb_agg(jsonb_build_array(a.event_id, v.event_id, v.drinks) order by a.event_id)
                   from public.event_attendance a join public.visits v on v.id = a.visit_id where a.user_id = p_user),
    'card', (select jsonb_agg(punches) from public.cards where user_id = p_user),
    'season', (select jsonb_agg(jsonb_build_array(season_id, xp)) from public.season_totals where user_id = p_user),
    'rewards', (select jsonb_agg(jsonb_build_array(reward_text, expires_at - created_at)) from public.rewards where user_id = p_user),
    'flags', (select jsonb_agg(jsonb_build_array(kind, detail)) from public.flags where user_id = p_user),
    -- Without 'early', which depends on the time of day.
    'challenges', (select jsonb_agg(jsonb_build_array(p.challenge_id, p.done, p.xp_paid) order by p.challenge_id)
                     from public.challenge_progress p join public.challenges h on h.id = p.challenge_id
                    where p.user_id = p_user and h.kind <> 'early'))
$$;
select is(pg_temp.earned('93000000-0000-4000-8000-000000000002'), pg_temp.earned('93000000-0000-4000-8000-000000000001'),
  'a sample visit earns exactly what the counter gives');
select is((select jsonb_agg(jsonb_build_array(source, delta) order by id) from public.xp_ledger where user_id = '93000000-0000-4000-8000-000000000002'),
  '[["first_visit", 40], ["event", 30], ["visit", 20], ["event", 30], ["visit", 10]]', 'and that is what the rules say');

-- The mark ---------------------------------------------------------------------
select is((select count(*) from private.test_database), 0::bigint, 'no migration and no seed marks a database');
select throws_ok('select pg_temp.load()', '42501', 'this database is not marked as a test database', 'load refuses without the mark');
select throws_ok('select private.sample_unload()', '42501', 'this database is not marked as a test database', 'unload refuses without the mark');
select is_empty($$
  select p.proname, r.role from pg_proc p join pg_namespace n on n.oid = p.pronamespace, (values ('anon'), ('authenticated')) r(role)
   where n.nspname = 'private' and p.proname like 'sample\_%' and has_function_privilege(r.role, p.oid, 'execute')
$$, 'no app role can run any of it');
select is_empty($$
  select t.t, r.role from (values ('private.test_database'), ('private.sample_rows')) t(t), (values ('anon'), ('authenticated')) r(role)
   where has_table_privilege(r.role, t.t, 'select, insert, update, delete')
$$, 'no app role can touch the mark or the record');
insert into private.test_database default values;

select throws_ok($$ select private.sample_load('{}', '[]') $$, '22023', null, 'load refuses what is not a list');
select throws_ok($$ select private.sample_load('[]', '[]') $$, '22023', null, 'load refuses an empty list of cafés');

-- The scores are a cache with the time they were worked out; now it is the same before and after.
select private.refresh_cafe_scores();
create temp table before as select * from pg_temp.snap();

-- Load -------------------------------------------------------------------------
create temp table made as select pg_temp.load() as made;
select diag('made: ' || made::text) from made;

select is(made -> 'cafe', '6', 'six cafés') from made;
select is(made -> 'brand', '5', 'five brands: two locations share one') from made;
select is(made -> 'people', '155', '150 customers and an owner for each brand') from made;
select is(made -> 'community', '3', 'three communities') from made;
select ok((made ->> 'event')::integer between 4 and 9, 'one or two events to come each, and past ones') from made;
select ok((made ->> 'visits')::integer between 700 and 1300, 'about a thousand visits') from made;
select is(made -> 'kept_from_before', '{}', 'nothing was there before') from made;

select is_empty($$ select * from before where tbl <> 'public.cafe_scores' except select * from pg_temp.snap() $$,
  'every row from before is still there and unchanged: the seed, the test numbers and their history (scores depend on every review in the city)');

create temp view my_visits as
  select v.*, c.brand_id, c.city, b.card_slots, (v.created_at at time zone 'Asia/Karachi')::date as day
    from public.visits v join public.cafes c on c.id = v.cafe_id join public.brands b on b.id = c.brand_id
   where v.user_id in (select pg_temp.sample('user'));

-- Cafés and people.
select is((select hours -> 'sun' from public.cafes where id in (select pg_temp.sample('cafe')) and name = 'Juniper'),
  '[["16:00", "02:00"]]', 'simple opening hours are read');
select is((select jsonb_build_array(hours -> 'fri', hours -> 'sat') from public.cafes where id in (select pg_temp.sample('cafe')) and name like 'Maple%'),
  '[[["08:00", "22:00"]], [["10:00", "23:00"]]]', 'hours in two parts are read');
select is((select count(*) from public.cafes c, jsonb_object_keys(c.hours) where c.id in (select pg_temp.sample('cafe'))), 42::bigint,
  'every café has a full week, also when the text cannot be read');
select is_empty($$ select id from public.brands where id in (select pg_temp.sample('brand')) and reward_text <> card_slots || ' punches = 1 free drink' $$,
  'the reward text matches the card');
select is_empty($$
  select c.id from public.cafes c where c.id in (select pg_temp.sample('cafe')) and (
    (select count(*) from public.cafe_staff s where s.cafe_id = c.id and s.role = 'owner') <> 1
    or (select count(*) from public.cafe_staff s join private.staff_pins p on p.cafe_staff_id = s.id
         where s.cafe_id = c.id and s.role = 'barista') not between 2 and 3)
$$, 'each café has one owner and two or three baristas with a PIN');
select is_empty($$ select s.id from pg_temp.sample('staff') s(id) left join private.staff_pins p on p.cafe_staff_id = s.id
  where p.pin_hash is distinct from extensions.crypt('0000', p.pin_hash) $$, 'and the PIN is 0000');
select is_empty($$ select phone from public.users where id in (select pg_temp.sample('user')) and phone !~ '^\+92399[0-9]{7}$' $$,
  'every number is in the unused 399 range');
select is((select count(distinct display_name) from public.users where id in (select pg_temp.sample('user'))), 155::bigint, 'every person has a different name');

-- Visits.
select is_empty($$ select id from my_visits where created_at > now() or created_at < now() - interval '99 days' or code_window <> private.code_window(created_at) $$,
  'visits are in the past, each in the code window of its time');
select is_empty('select user_id, code_window from my_visits group by 1, 2 having count(*) > 1', 'one visit per person per code window');
select is_empty('select v.id from my_visits v where private.is_brand_staff(v.user_id, v.brand_id)', 'staff have no visit at their own brand');
select ok((select count(*) > 0 from my_visits v join public.cafe_staff s on s.user_id = v.user_id), 'staff do visit other cafés');
select is_empty($$ select v.id from my_visits v join public.cafe_staff s on s.id = v.staff_id
  where s.cafe_id <> v.cafe_id or s.created_at > v.created_at $$, 'the café''s own staff recorded each visit');
select is_empty($$ select v.id from my_visits v join public.users u on u.id = v.user_id join public.cafes c on c.id = v.cafe_id
  where v.created_at < u.created_at or v.created_at < c.created_at $$, 'nobody visits before they or the café joined');
select ok((select max(n) > 8 * min(n) from (select count(v.id) n from pg_temp.sample('cafe') c left join my_visits v on v.cafe_id = c group by c) t),
  'some cafés are busy and some see almost nobody');
select ok((select max(n) >= 15 and min(n) = 0 and percentile_disc(0.5) within group (order by n) <= 5
  from (select count(v.id) n from pg_temp.sample('user') u left join my_visits v on v.user_id = u group by u) t),
  'a few regulars, many who come now and then, some never');

-- Punches, cards and rewards.
select is_empty($$ select v.id from my_visits v left join public.punch_ledger p on p.visit_id = v.id and p.reason = 'visit'
  group by v.id, v.drinks having count(p.id) <> (v.drinks > 0)::integer or coalesce(sum(p.delta), 0) <> v.drinks $$, 'one punch per drink');
select is_empty($$ select w.id from public.rewards w join public.brands b on b.id = w.brand_id
  left join public.punch_ledger p on p.reward_id = w.id and p.reason = 'card_full' and p.visit_id = w.visit_id
  where w.user_id in (select pg_temp.sample('user')) group by w.id, b.card_slots having count(p.id) <> 1 or sum(p.delta) <> -b.card_slots $$,
  'each reward took one full card');
select is_empty($$ select c.user_id, c.brand_id from public.cards c join public.brands b on b.id = c.brand_id
  where c.user_id in (select pg_temp.sample('user')) and (c.punches, b.card_slots > c.punches) is distinct from
    ((select sum(p.delta) from public.punch_ledger p where p.user_id = c.user_id and p.brand_id = c.brand_id), true) $$,
  'every card equals its ledger and is not full');
select is_empty($$ select v.user_id, v.brand_id from my_visits v group by v.user_id, v.brand_id, v.card_slots
  having sum(v.drinks) / v.card_slots <> (select count(*) from public.rewards w where w.user_id = v.user_id and w.brand_id = v.brand_id)
    or sum(v.drinks) % v.card_slots <> (select c.punches from public.cards c where c.user_id = v.user_id and c.brand_id = v.brand_id) $$,
  'full cards are rewards and the rest is on the new card');
select is_empty($$ select w.id from public.rewards w left join public.cafes c on c.id = w.redeemed_cafe_id left join public.cafe_staff s on s.id = w.redeemed_staff_id
  where w.user_id in (select pg_temp.sample('user')) and (w.expires_at <> w.created_at + interval '90 days'
    or (w.redeemed_at is not null and (w.redeemed_at <= w.created_at or w.redeemed_at >= w.expires_at or w.redeemed_at > now()
        or c.brand_id <> w.brand_id or s.cafe_id <> c.id))) $$,
  'rewards last 90 days and are redeemed in time, at the brand, by its staff');
select ok(count(*) filter (where redeemed_at is not null) > 0 and count(*) filter (where redeemed_at is null and expires_at > now() + interval '7 days') > 0
    and count(*) filter (where redeemed_at is null and expires_at between now() and now() + interval '7 days') between 1 and 6
    and count(*) filter (where redeemed_at is null and expires_at < now()) > 0,
  'some rewards are redeemed, some wait, a few end within a week and some have expired')
  from public.rewards where user_id in (select pg_temp.sample('user'));
select is_empty($$ select v.id from my_visits v full join (select * from public.flags where user_id in (select pg_temp.sample('user'))) f on f.visit_id = v.id
  where (v.drinks > 10) is distinct from (f.id is not null) $$, 'every order above 10 drinks is flagged, and nothing else');

-- XP, worked out again from the visits alone.
select is_empty($$
  with ordered as (
    select v.*, row_number() over w as nth, lag(v.drinks) over w as earlier
      from my_visits v window w as (partition by v.user_id, v.cafe_id, v.day, v.drinks > 0 order by v.created_at)
  ), due as (
    select id, 10 * case nth when 1 then least(drinks, 3) when 2 then least(drinks, 3 - least(earlier, 3)) else 0 end as xp from ordered
  )
  select d.id from due d left join public.xp_ledger x on x.visit_id = d.id and x.source = 'visit' where d.xp <> coalesce(x.delta, 0)
$$, '10 XP per drink, for 3 drinks and 2 check-ins per café per day');
select ok(exists (select 1 from my_visits group by user_id, cafe_id, day having count(*) > 2), 'somebody did check in three times in a day');
select is_empty($$
  select v.id from (select id, row_number() over (partition by user_id, cafe_id order by created_at) = 1 as first from my_visits) v
    left join public.xp_ledger x on x.visit_id = v.id and x.source = 'first_visit' where coalesce(x.delta, 0) <> case when v.first then 40 else 0 end
$$, '40 XP for the first visit to a café and only then');
select is_empty($$ select x.id from public.xp_ledger x join public.seasons s on s.id = x.season_id join my_visits v on v.id = x.visit_id
  where x.created_at <> v.created_at or x.user_id <> v.user_id or x.cafe_id <> v.cafe_id or s.city <> v.city or x.city <> v.city
    or x.created_at < s.starts_at or x.created_at >= s.ends_at $$, 'XP is in the season of its visit');
select is_empty($$
  select * from (select user_id, season_id, xp::bigint, reached_at from public.season_totals where user_id in (select pg_temp.sample('user'))) t
  full join (select user_id, season_id, sum(delta) as xp, max(created_at) as reached_at from public.xp_ledger
              where user_id in (select pg_temp.sample('user')) group by 1, 2) l using (user_id, season_id, xp, reached_at)
  where t.user_id is null or l.user_id is null
$$, 'every season total equals its ledger, and dates from its last XP');

-- Communities.
select results_eq($$ select kind, tag, char_length(about) <= 400 from public.communities where id in (select pg_temp.sample('community')) order by name $$,
  $$ values ('Book circle', 'Books', true), ('Run crew', 'Running', true), ('Social meetup', 'Games', true) $$, 'kinds, tags and About');
select isnt((select slug from public.communities where id in (select pg_temp.sample('community')) and name = 'Dog Ear Readers'), 'dog-ear-readers',
  'a slug that is taken gets another');
select is_empty($$ select c.id from public.communities c where c.id in (select pg_temp.sample('community'))
  and ((select count(*) from public.community_roles r where r.community_id = c.id) not between 1 and 3
    or (select count(*) from public.community_roles r where r.community_id = c.id and r.role = 'organiser') <> 1
    or exists (select 1 from public.community_roles r where r.community_id = c.id
                and not exists (select 1 from public.community_members m where m.community_id = c.id and m.user_id = r.user_id))) $$,
  'one organiser and up to two co-hosts, all members');
select ok((select count(*) filter (where show_name) between 10 and 75 from public.users where id in (select pg_temp.sample('user'))),
  'some people show their name and most do not');
select is_empty($$ select e.id from public.events e where e.id in (select id from private.sample_rows where kind = 'event' and n % 10 <> 9)
  and (e.status <> 'confirmed' or e.starts_at not between now() and now() + interval '15 days' or e.cafe_id not in (select pg_temp.sample('cafe'))
    or public.going_count(e) > e.capacity) $$, 'events are confirmed, in the coming two weeks, at a sample café, and never over capacity');
select is((select count(*) from public.events e where e.id in (select pg_temp.sample('event')) and public.places_left(e) = 0), 1::bigint, 'one event is full');
select is_empty($$ select 1 from public.event_rsvps r join public.users u on u.id = r.user_id where not u.show_name_asked and u.id in (select pg_temp.sample('user')) $$,
  'everyone who answered an event was asked about their name');

-- Attendance.
create temp view past as select e.* from public.events e where e.id in (select id from private.sample_rows where kind = 'event' and n % 10 = 9);
select ok((select count(*) > 0 from past), 'there are past events');
select is_empty($$ select e.id from public.events e where e.id in (select id from past) and (e.status <> 'confirmed'
  or e.ends_at >= now() or e.starts_at < now() - interval '15 days' or e.created_at >= e.starts_at or public.going_count(e) >= e.capacity
  or e.starts_at < (select m.created_at from public.communities m where m.id = e.community_id)
  or exists (select 1 from public.event_rsvps r where r.event_id = e.id and r.created_at > e.starts_at)) $$,
  'they are over, within two weeks, with room left, and answered before they began');
select ok((select count(*) from public.event_attendance a join past e on e.id = a.event_id)
  between 3 and (select count(*) - 1 from public.event_rsvps r join past e on e.id = r.event_id where r.status = 'going'),
  'some of those going came, and not all');
select is_empty($$
  select coalesce(v.id, a.visit_id) from (select * from my_visits where event_id is not null) v
    full join (select * from public.event_attendance where user_id in (select pg_temp.sample('user'))) a on a.visit_id = v.id
    left join past e on e.id = v.event_id
   where v.id is null or a.visit_id is null or e.id is null or a.event_id <> v.event_id or a.user_id <> v.user_id or a.created_at <> v.created_at
      or v.cafe_id <> e.cafe_id or v.created_at not between e.starts_at - interval '30 minutes' and e.ends_at
      or not exists (select 1 from public.event_rsvps r where r.event_id = e.id and r.user_id = v.user_id and r.status = 'going')
$$, 'each attendance is a visit by someone going, at the host café, inside the event''s window');
select is_empty('select id from my_visits where drinks = 0 and event_id is null', 'only an event visit may have no drinks');
select is_empty($$
  with ranked as (
    select v.id, v.user_id, v.event_id, o.user_id is not null as runs,
           row_number() over (partition by v.user_id, v.day, o.user_id is not null order by v.created_at) as nth
      from my_visits v join past e on e.id = v.event_id
      left join public.community_roles o on o.community_id = e.community_id and o.user_id = v.user_id
  )
  select coalesce(r.id, x.visit_id) from ranked r
    full join (select * from public.xp_ledger where source = 'event' and user_id in (select pg_temp.sample('user'))) x on x.visit_id = r.id
   where r.id is null or coalesce(x.delta, 0) <> case when r.runs or r.nth > 2 then 0 else 30 end
      or x.source_id <> concat_ws(':', r.event_id, r.user_id, 0)
$$, '30 XP per event, for 2 events a day, and none for its organisers');

-- Again ------------------------------------------------------------------------
create temp table once as select * from pg_temp.snap();
select is(pg_temp.load(), (select made from made), 'loading again gives the same counts');
select is_empty('(select * from once except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from once)',
  'loading twice is loading once, row by row');
select isnt(pg_temp.load(2) - 'cafe', (select made - 'cafe' from made), 'another seed number gives another world');

-- Unload -------------------------------------------------------------------------
select is(private.sample_unload(), '{"kept": {}}', 'unload keeps nothing');
select is_empty('(select * from before except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from before)',
  'after unload every table is exactly as before');
select is(private.sample_unload(), '{"kept": {}}', 'unloading again does nothing');

-- A real account that used the sample world keeps what it did ----------------------
select pg_temp.load();
create temp table target as
  select e.id as event_id, e.community_id, s.id as staff_id, c.id as cafe_id
    from public.events e
    join private.sample_rows x on x.id = e.id and x.n = 11
    join private.sample_rows q on q.kind = 'cafe' and q.n = 1
    join public.cafes c on c.id = q.id
    join public.cafe_staff s on s.cafe_id = c.id and s.role = 'owner';
select private.sample_visit(gen_random_uuid(), c, b, t.staff_id, '93000000-0000-4000-8000-000000000003', 13, now(), t.event_id)
  from target t join public.cafes c on c.id = t.cafe_id join public.brands b on b.id = c.brand_id;
insert into public.community_members (community_id, user_id) select community_id, '93000000-0000-4000-8000-000000000003' from target;
delete from public.event_rsvps where (event_id, user_id) = (select r.event_id, r.user_id from public.event_rsvps r join target t using (event_id) limit 1);
insert into public.event_rsvps (event_id, user_id, status) select event_id, '93000000-0000-4000-8000-000000000003', 'going' from target;
create temp table theirs as select * from pg_temp.snap() where line ->> 'user_id' = '93000000-0000-4000-8000-000000000003';

select ok(count(*) >= 9, 'the real account has rows in the sample world') from theirs;
select is(private.sample_unload() #>> '{kept,community}', '1', 'unload keeps the community the real account joined');
select is_empty('select * from theirs except select * from pg_temp.snap()', 'and every row the real account has');
select is_empty('select * from before except select * from pg_temp.snap()', 'and everything from before');
select is((select count(*) from public.users where phone like '+92399%'), 0::bigint, 'and none of the sample people');
select is(pg_temp.load() -> 'cafe', '6', 'the next load takes the kept rows up again');
select is_empty('select * from theirs except select * from pg_temp.snap()', 'the real account still has every row');
select is((select s.role::text from public.cafe_staff s join target t on t.staff_id = s.id), 'owner', 'the kept café has its owner back');
select is((select public.places_left(e) from public.events e join target t on t.event_id = e.id), 0, 'the full event counts the real person');
select is_empty('select e.id from public.events e where public.going_count(e) > e.capacity', 'and nobody is over capacity');

select * from finish();
rollback;
