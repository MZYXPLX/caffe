-- The numbers on a person's page (20270124110000): what counts, and still after a check-in is deleted; up to yesterday for
-- the person, once a week for everybody else. And that no page moves when somebody walks into a café. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('23100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- A time in Lahore, so many days ago.
create function pg_temp.day(p_ago integer, p_time interval default '12 hours') returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') - make_interval(days => p_ago) + p_time) at time zone 'Asia/Karachi'
$$;
create function pg_temp.page(viewer integer, person integer default 1) returns jsonb language sql as $$
  select pg_temp.act(viewer, format('select public.person_page(%L)', pg_temp.uid(person)))::jsonb
$$;
-- "visits cafés new | events hosted | hangouts hosted", as this person reads them on page 1.
create function pg_temp.n(viewer integer) returns text language sql as $$
  select format('%s %s %s | %s %s | %s %s', p #> '{coffee,visits}', p #> '{coffee,cafes}', p #> '{coffee,new_this_month}',
                p #> '{activities,events}', p #> '{activities,events_hosted}', p #> '{activities,hangouts}', p #> '{activities,hangouts_hosted}')
    from pg_temp.page(viewer) p
$$;
-- The page as everybody gets it.
create function pg_temp.pages() returns jsonb language sql as $$
  select jsonb_object_agg(n, pg_temp.page(n)) from generate_series(1, 6) n
$$;
-- 1 when yesterday was in this month, else 0.
create function pg_temp.m() returns integer language sql stable as $$
  select (extract(day from now() at time zone 'Asia/Karachi') > 1)::integer
$$;

-- 1 is hers, 2 a man and 3 a woman who are friends of hers, 4 nobody to her, 5 blocked by her, 6 has hidden her.
insert into auth.users (id, phone) select pg_temp.uid(n), '9230231000' || lpad(n::text, 2, '0') from generate_series(1, 6) n;
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(1, 6) n);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', n in (1, 3), 5, now(), n in (1, 3), now() from generate_series(1, 6) n;
insert into private.friends (person_a, person_b) select pg_temp.uid(1), pg_temp.uid(n) from unnest(array[2, 3]) n;
select pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(5))), pg_temp.act(6, format('select public.hide_person(%L)', pg_temp.uid(1)));

insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(200), 'Example Brand', 6, 'One free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), pg_temp.uid(200), 'Example ' || n, extensions.st_point(74.34 + n * 0.01, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live', n <> 4
  from generate_series(1, 6) n;
insert into public.cafe_staff (id, cafe_id, display_name, role) select pg_temp.uid(210 + n), pg_temp.uid(200 + n), 'Barista', 'barista' from unnest(array[1, 2, 3, 5, 6]) n;
create sequence pg_temp.windows;
create function pg_temp.scan(cafe integer, p_at timestamptz, p_method text default 'pass', p_undone boolean default false, p_event integer default null) returns uuid language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window, created_at, undone_at, undone_staff_id, event_id)
  values (pg_temp.uid(1), pg_temp.uid(200 + cafe), pg_temp.uid(210 + cafe), 1, p_method, case when p_method = 'pass' then nextval('pg_temp.windows') end, p_at,
          case when p_undone then p_at + interval '1 minute' end, case when p_undone then pg_temp.uid(210 + cafe) end, pg_temp.uid(p_event))
  returning id
$$;
create function pg_temp.checked_in(cafe integer, p_at timestamptz) returns void language sql as $$
  insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, counted)
  values (pg_temp.uid(1), gen_random_uuid(), pg_temp.uid(200 + cafe), p_at, p_at + interval '2 hours', p_at + interval '1 hour', true)
$$;

-- First everybody reads up to yesterday, so that what counts can be asked on any day of the week. "Once a week" below has the
-- real step back.
create temporary table real_step as select pg_get_functiondef('private.counted_before'::regproc) as def;
create or replace function private.counted_before(p_viewer uuid, p_person uuid, p_now timestamptz default now()) returns date
language sql stable set search_path = '' as $$ select private.lahore_date(p_now) $$;

-- ---------------------------------------------------------------------------
-- Visits and cafés
-- ---------------------------------------------------------------------------
select is(pg_temp.n(2), '0 0 0 | 0 0 | 0 0', 'nothing yet');
select pg_temp.scan(1, pg_temp.day(40, '10 hours')), pg_temp.scan(1, pg_temp.day(40, '20 hours')), pg_temp.scan(1, pg_temp.day(39));
select is(pg_temp.n(2), '2 1 0 | 0 0 | 0 0', 'scans: one a café and day');
select pg_temp.scan(2, pg_temp.day(39), p_undone => true), pg_temp.scan(3, pg_temp.day(39), 'phone');
select is(pg_temp.n(2), '2 1 0 | 0 0 | 0 0', 'not one that was taken back, nor one by phone number');
select pg_temp.checked_in(1, pg_temp.day(40, '15 hours')), pg_temp.checked_in(4, pg_temp.day(36, '10 hours')), pg_temp.checked_in(4, pg_temp.day(36, '18 hours')),
       pg_temp.checked_in(4, pg_temp.day(35, '0 hours')), pg_temp.checked_in(2, pg_temp.day(31, '23 hours 59 minutes'));
select is(pg_temp.n(2), '5 3 0 | 0 0 | 0 0', 'check-ins count with them, one a café and day');

select is((select s.error from private.daily_step('old_check_ins') s), null, 'the night comes');
select is((select count(*) from private.check_ins), 0::bigint, 'their check-ins are deleted');
select is(pg_temp.n(2), '5 3 0 | 0 0 | 0 0', 'and no number falls');
select is((select to_jsonb(v) from private.kept_visits v), jsonb_build_object('user_id', pg_temp.uid(1), 'visits', 3), 'kept: how many visits they were, without those a scan has');
select is((select jsonb_agg(to_jsonb(c) order by c.cafe_id) from private.kept_cafes c),
  (select jsonb_agg(jsonb_build_object('user_id', pg_temp.uid(1), 'cafe_id', pg_temp.uid(200 + n)) order by n) from unnest(array[1, 2, 4]) n), 'and which cafés, without a day');
select is((select string_agg(a.attname, ' ' order by a.attrelid::regclass::text, a.attnum) from pg_catalog.pg_attribute a
            where a.attrelid in ('private.kept_visits'::regclass, 'private.kept_cafes'::regclass) and a.attnum > 0), 'user_id cafe_id user_id visits', 'nothing else is kept');
select private.delete_old_check_ins();
select is(pg_temp.n(2), '5 3 0 | 0 0 | 0 0', 'a second time changes nothing');
select pg_temp.checked_in(4, pg_temp.day(33)), pg_temp.checked_in(4, pg_temp.day(30, '0 hours'));
select is(pg_temp.n(2), '7 3 0 | 0 0 | 0 0', 'two more');
select private.delete_old_check_ins();
select is(pg_temp.n(2) || ', ' || (select count(*) from private.check_ins), '7 3 0 | 0 0 | 0 0, 1', 'the thirtieth day back is still there, whole');

select pg_temp.checked_in(5, pg_temp.day(1, '23 hours 59 minutes'));
select is(pg_temp.n(2), format('8 4 %s | 0 0 | 0 0', pg_temp.m()), 'yesterday, at a café that is new this month');
select pg_temp.scan(5, pg_temp.day(1, '9 hours'));
select is(pg_temp.n(2), format('8 4 %s | 0 0 | 0 0', pg_temp.m()), 'a scan and a check-in there on one day are one visit');

-- ---------------------------------------------------------------------------
-- Events and hangouts
-- ---------------------------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.uid(400 + n), 'Example Circle ' || n, 'example-circle-231-' || n, 'Book circle', 'Books', 'Gulberg III', 'Every week' from generate_series(1, 2) n;
insert into public.community_members (community_id, user_id) select pg_temp.uid(400 + n), pg_temp.uid(1) from generate_series(1, 2) n;
insert into public.community_roles (community_id, user_id, role, display_name, created_at)
values (pg_temp.uid(402), pg_temp.uid(1), 'organiser', 'Person 1', pg_temp.day(20)), (pg_temp.uid(402), pg_temp.uid(3), 'co-host', 'Person 3', pg_temp.day(1));
update public.users set show_name = true where id = pg_temp.uid(1);
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, audience, status) values
  (pg_temp.uid(501), pg_temp.uid(401), pg_temp.uid(202), 'She was there', pg_temp.day(5, '20 hours'), pg_temp.day(5, '22 hours'), 20, 'open', 'confirmed'),
  (pg_temp.uid(502), pg_temp.uid(401), pg_temp.uid(202), 'For women', pg_temp.day(4, '20 hours'), pg_temp.day(4, '22 hours'), 20, 'women', 'confirmed'),
  (pg_temp.uid(503), pg_temp.uid(402), pg_temp.uid(201), 'Hers', pg_temp.day(3, '20 hours'), pg_temp.day(3, '22 hours'), 20, 'open', 'confirmed'),
  (pg_temp.uid(504), pg_temp.uid(402), pg_temp.uid(201), 'Cancelled', pg_temp.day(3, '17 hours'), pg_temp.day(3, '18 hours'), 20, 'open', 'cancelled'),
  (pg_temp.uid(505), pg_temp.uid(402), pg_temp.uid(201), 'Tonight', pg_temp.day(0, '0 hours'), pg_temp.day(0, '1 minute'), 20, 'open', 'confirmed'),
  (pg_temp.uid(506), pg_temp.uid(402), pg_temp.uid(201), 'Before she organised it', pg_temp.day(25, '20 hours'), pg_temp.day(25, '22 hours'), 20, 'open', 'confirmed'),
  (pg_temp.uid(507), pg_temp.uid(402), pg_temp.uid(201), 'Hers, and scanned', pg_temp.day(2, '20 hours'), pg_temp.day(2, '22 hours'), 20, 'open', 'confirmed'),
  (pg_temp.uid(508), pg_temp.uid(401), pg_temp.uid(203), 'Written down late', pg_temp.day(1, '20 hours'), pg_temp.day(1, '22 hours'), 20, 'open', 'confirmed');
insert into public.event_attendance (event_id, user_id, visit_id, created_at)
select pg_temp.uid(e.id), pg_temp.uid(1), pg_temp.scan(e.cafe, pg_temp.day(e.ago, '21 hours'), p_event => e.id), pg_temp.day(e.ago, '21 hours')
  from (values (501, 2, 5), (502, 2, 4), (507, 1, 2)) e(id, cafe, ago);
select is(pg_temp.n(3), format('11 4 %s | 4 2 | 0 0', pg_temp.m()), 'the events she was scanned in at and those of her community since she organises it, each once');
select is(pg_temp.n(1), pg_temp.n(3), 'her own page has the same numbers');
select is(pg_temp.n(2), format('11 4 %s | 3 2 | 0 0', pg_temp.m()), 'one for women is in no number a man reads');
select is((select string_agg(c ->> 'events', ' ' order by c ->> 'name') from jsonb_array_elements(pg_temp.page(n) -> 'communities') c), case n when 2 then '1 2' else '2 2' end, 'for each community she shows, for person ' || n)
  from unnest(array[1, 2, 3]) n;

insert into private.hangouts (id, starter_id, title, starts_at, people, city) values
  (pg_temp.uid(601), pg_temp.uid(1), 'Hers', pg_temp.day(9), 4, 'Lahore'), (pg_temp.uid(602), pg_temp.uid(3), 'She went', pg_temp.day(1), 4, 'Lahore'),
  (pg_temp.uid(603), pg_temp.uid(1), 'Today', pg_temp.day(0, '0 hours'), 4, 'Lahore');
insert into private.hangout_people (hangout_id, user_id, state, accepted_at) values
  (pg_temp.uid(601), pg_temp.uid(3), 'accepted', pg_temp.day(10)), (pg_temp.uid(602), pg_temp.uid(1), 'accepted', pg_temp.day(10)), (pg_temp.uid(603), pg_temp.uid(3), 'accepted', pg_temp.day(10));
select is(pg_temp.n(3), format('11 4 %s | 4 2 | 2 1', pg_temp.m()), 'hangouts she went to, and how many of them were hers: not one of today');

-- ---------------------------------------------------------------------------
-- Nobody can tell from her page that she is out
-- ---------------------------------------------------------------------------
insert into public.season_totals (user_id, season_id, xp, reached_at) values (pg_temp.uid(1), private.season_for('Lahore', now()), 120, now());
select pg_temp.act(1, 'select public.set_home_area(''Gulberg III'')');
create temporary table was as select pg_temp.pages() as pages;
select is((select string_agg(p.value ->> 'state', ' ' order by p.key) from was, jsonb_each(was.pages) p), 'open open open unavailable unavailable unavailable', 'who may open it');
select matches(pg_temp.act(1, format('select public.check_in(%L, %L)', pg_temp.uid(202), pg_temp.uid(701))), '"on": true', 'she checks in');
select is(pg_temp.pages(), (select pages from was), 'not answered yet: every page is as it was');
select matches(pg_temp.act(1, format('select public.share_check_in(%L, false, 1)', pg_temp.uid(701))), '"share": false', '"Not now"');
select is(pg_temp.pages(), (select pages from was), 'as it was');
select pg_temp.act(1, 'select public.leave_cafe()');
select is(pg_temp.pages(), (select pages from was), '"I''ve left": as it was');
select pg_temp.scan(3, now());
select is(pg_temp.pages(), (select pages from was), 'a barista scans her at a café she had never been to: as it was');
insert into public.event_attendance (event_id, user_id, visit_id, created_at) values (pg_temp.uid(508), pg_temp.uid(1), pg_temp.scan(3, now(), p_event => 508), now());
select is(pg_temp.pages(), (select pages from was), 'and yesterday''s event is written down only now: as it was');
select pg_temp.act(1, $$select public.set_page_visibility('private')$$);
select is(pg_temp.page(2), '{"state": "private", "name": "Person 1", "initials": "P1"}'::jsonb, 'a private page says her name and no more');
select pg_temp.act(1, $$select public.set_page_visibility('everyone')$$);
-- That this test would see it: tomorrow, with all of today as yesterday.
update public.visits set created_at = created_at - interval '1 day' where user_id = pg_temp.uid(1) and created_at = now();
update public.event_attendance set created_at = created_at - interval '1 day' where user_id = pg_temp.uid(1) and created_at = now();
update private.check_ins set created_at = created_at - interval '1 day', ends_at = ends_at - interval '1 day', left_at = created_at - interval '1 day' where id = pg_temp.uid(701);
select is(pg_temp.n(3), format('13 5 %s | 5 2 | 2 1', 2 * pg_temp.m()), 'the next day it counts: two cafés, one of them new, and the event');

-- ---------------------------------------------------------------------------
-- Once a week
-- ---------------------------------------------------------------------------
do $$ begin execute (select def from real_step); end $$;
-- Every quarter of an hour of three weeks. 1 March 2027 is a Monday.
create temporary table quarters as select t from generate_series('2027-03-01 00:00+05'::timestamptz, '2027-03-21 23:45+05', '15 minutes') t;
select is((select string_agg(x.step || ' from ' || x.since, ', ' order by x.step)
             from (select private.counted_before(pg_temp.uid(2), pg_temp.uid(1), q.t) as step, to_char(min(q.t) at time zone 'Asia/Karachi', 'Dy HH24:MI') as since from quarters q group by 1) x),
  '2027-02-22 from Mon 00:00, 2027-03-01 from Mon 06:00, 2027-03-08 from Mon 06:00, 2027-03-15 from Mon 06:00', 'for others the numbers move on Monday at six, and stay the same until the next one');
select ok((select bool_and(private.counted_before(pg_temp.uid(1), pg_temp.uid(1), q.t) = private.lahore_date(q.t)) from quarters q), 'for herself they count up to yesterday');

-- This week as others have it: its Monday, or before six on a Monday the one before.
create temporary table week as select private.counted_before(pg_temp.uid(2), pg_temp.uid(1)) as monday, pg_temp.page(1) as own, pg_temp.page(3) as others;
create function pg_temp.on_day(p_day date, p_time interval) returns timestamptz language sql stable as $$ select (p_day + p_time) at time zone 'Asia/Karachi' $$;
create function pg_temp.more(viewer integer) returns text language sql as $$
  select format('%s visits, %s events, %s hangouts', x.now #>> '{coffee,visits}', x.now #>> '{activities,events}', x.now #>> '{activities,hangouts}')
    from (select (select jsonb_object_agg(g.key, (select jsonb_object_agg(e.key, e.value::text::integer - (g.value ->> e.key)::integer) from jsonb_each(pg_temp.page(viewer) -> g.key) e))
                    from week w, jsonb_each(jsonb_build_object('coffee', case viewer when 1 then w.own else w.others end -> 'coffee',
                                                               'activities', case viewer when 1 then w.own else w.others end -> 'activities')) g) as now) x
$$;
-- On that Monday: a check-in with "Not now", an event and a hangout.
select pg_temp.checked_in(4, pg_temp.on_day(monday, '12 hours')) from week;
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.uid(509), pg_temp.uid(401), pg_temp.uid(206), 'This week', pg_temp.on_day(monday, '1 hour'), pg_temp.on_day(monday, '2 hours'), 20, 'confirmed' from week;
insert into public.event_attendance (event_id, user_id, visit_id, created_at)
select pg_temp.uid(509), pg_temp.uid(1), pg_temp.scan(6, pg_temp.on_day(monday, '1 hour'), p_event => 509), pg_temp.on_day(monday, '1 hour') from week;
insert into private.hangouts (id, starter_id, title, starts_at, people, city) select pg_temp.uid(604), pg_temp.uid(3), 'This week', pg_temp.on_day(monday, '3 hours'), 4, 'Lahore' from week;
-- Let in before it began, also when it is a week earlier below: only who was going at the start is counted.
insert into private.hangout_people (hangout_id, user_id, state, accepted_at) select pg_temp.uid(604), pg_temp.uid(1), 'accepted', pg_temp.on_day(monday - 8, '12 hours') from week;
select is(pg_temp.page(3), (select others from week), 'out this week: a friend reads the page she read before');
select is(pg_temp.more(1), case when monday < private.lahore_date(now()) then '2 visits, 1 events, 1 hangouts' else '0 visits, 0 events, 0 hangouts' end, 'she reads it herself the day after') from week;
-- A week later, which is the same as all of it a week earlier.
update private.check_ins k set created_at = k.created_at - interval '7 days', ends_at = k.ends_at - interval '7 days', left_at = k.left_at - interval '7 days'
  from week w where k.user_id = pg_temp.uid(1) and k.created_at = pg_temp.on_day(w.monday, '12 hours');
update public.visits set created_at = created_at - interval '7 days' where event_id = pg_temp.uid(509);
update public.event_attendance set created_at = created_at - interval '7 days' where event_id = pg_temp.uid(509);
update public.events set starts_at = starts_at - interval '7 days', ends_at = ends_at - interval '7 days' where id = pg_temp.uid(509);
update private.hangouts set starts_at = starts_at - interval '7 days' where id = pg_temp.uid(604);
select is(pg_temp.more(n), '2 visits, 1 events, 1 hangouts', 'the Monday after, for person ' || n) from unnest(array[1, 3]) n;

-- A scan on Sunday night that the barista takes back after midnight never counts.
create temporary table late as select pg_temp.scan(1, pg_temp.on_day(monday - 1, '23 hours 57 minutes')) as id from week;
update public.visits v set undone_at = pg_temp.on_day(w.monday, '4 minutes'), undone_staff_id = v.staff_id from week w, late l where v.id = l.id;
select is(pg_temp.more(n), '2 visits, 1 events, 1 hangouts', 'a scan that was taken back after midnight, for person ' || n) from unnest(array[1, 3]) n;
select is(private.counted_before(pg_temp.uid(2), pg_temp.uid(1), pg_temp.on_day(monday, '4 minutes')), monday - 7, 'and nobody else saw it come and go') from week;

-- The tick keeps to the same step.
insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window, created_at)
select pg_temp.uid(3), pg_temp.uid(201), pg_temp.uid(211), 1, 'pass', 1, pg_temp.on_day(monday, '1 hour') from week;
select is(pg_temp.page(1, 3) ->> 'scanned', 'false', 'scanned for the first time this week: no tick for others yet');
update public.visits set created_at = created_at - interval '7 days' where user_id = pg_temp.uid(3);
select is(pg_temp.page(1, 3) ->> 'scanned', 'true', 'a week later there is');

-- ---------------------------------------------------------------------------
-- What the page never says
-- ---------------------------------------------------------------------------
select ok(p ->> 'season' is null and p ? 'season' and p::text !~* '"(xp|rank|place|points)"', 'no XP and no rank for person ' || n) from generate_series(1, 6) n, pg_temp.page(n) p where p ->> 'state' = 'open';
select is(pg_temp.page(2) ->> 'area' || ', ' || (pg_temp.page(2) ->> 'city'), 'Gulberg, Lahore', 'the group of her neighbourhood');
select ok(pg_temp.page(2)::text !~ 'Gulberg III', 'never the exact one');
select is(pg_temp.act(1, 'select public.my_page()')::jsonb ->> 'area', 'Gulberg III', 'which only she reads');
select ok(not has_function_privilege(r, 'public.season_board(text, text)', 'execute'), 'the board with everybody''s XP is closed for ' || r) from unnest(array['anon', 'authenticated']) r;
select ok(pg_temp.page(2)::text !~ 'Example [1-6]|\d\d:\d\d|\d{4}-\d\d-\d\d', 'no café, no day and no hour');
-- Everything else somebody can be told about her, by the functions about people.
select ok(pg_temp.act(v, q) !~* '"(xp|rank)"', format('no XP and no rank in %s for %s', q, v))
  from unnest(array[2, 3]) v,
       unnest(array['select public.my_friends()', 'select public.friends_at_cafes()', 'select public.my_chats()', 'select public.my_hangouts()', 'select public.my_blocked_people()',
                    format('select public.hangout_page(%L)', pg_temp.uid(602)), format('select public.community_more(%L)', pg_temp.uid(402))]) q;

-- ---------------------------------------------------------------------------
-- What is kept is hers
-- ---------------------------------------------------------------------------
select ok(not has_table_privilege(r, t, 'select') and not has_table_privilege(r, t, 'insert') and not has_table_privilege(r, t, 'update') and not has_table_privilege(r, t, 'delete'), r || ' cannot touch ' || t)
  from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['private.kept_visits', 'private.kept_cafes']) t;
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f)
  from unnest(array['anon', 'authenticated']) r,
       unnest(array['private.scan_days(uuid, date)', 'private.counted_before(uuid, uuid, timestamptz)', 'private.delete_check_ins_of(uuid, timestamptz)', 'private.page_events(uuid, uuid)', 'private.page_hangouts(uuid, uuid)', 'private.page_numbers(uuid, uuid)']) f;
select is(pg_temp.act(1, 'select public.my_data()')::jsonb -> 'old_check_ins', '{"visits": 4, "cafes": ["Example 1", "Example 2", "Example 4"]}'::jsonb, 'it is in her export');
select is(pg_temp.act(2, 'select public.my_data()')::jsonb -> 'old_check_ins', '{"visits": 0, "cafes": []}'::jsonb, 'and in nobody else''s');
select private.archive_account(pg_temp.uid(1));
select is((select count(*) from private.kept_visits) + (select count(*) from private.kept_cafes), 0::bigint, 'it goes with the account');
select ok(not a.data ?| array['private.kept_visits', 'private.kept_cafes'], 'and into no archive') from private.archived_accounts a where a.user_id = pg_temp.uid(1);
select is(pg_temp.page(2), '{"state": "left"}'::jsonb, 'her page says that she left');
select private.restore_account(a.id) from private.archived_accounts a where a.user_id = pg_temp.uid(1);
select is(pg_temp.act(1, 'select public.my_data()')::jsonb -> 'old_check_ins', '{"visits": 0, "cafes": []}'::jsonb, 'an account that is put back starts without it');

select * from finish();
rollback;
