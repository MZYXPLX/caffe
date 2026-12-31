-- Attendance at the barista's scan: staff_scan's events, staff_record_visit with an event, and
-- staff_undo_visit taking it back. now() stands still in a test, so the window's edges are exact.
begin;
create extension if not exists pgtap with schema extensions;
select plan(68);

create function pg_temp.keep(k text, v jsonb) returns void language sql as $$
  select set_config('caffe_test.' || k, v::text, true)
$$;
create function pg_temp.j(k text) returns jsonb language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')::jsonb
$$;
create function pg_temp.vid(k text) returns uuid language sql as $$
  select (pg_temp.j(k) ->> 'visit_id')::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('13000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d1300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c1300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b1300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f1300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.ev(n integer) returns uuid language sql immutable as $$
  select ('e1300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- The pass of customer n, `step` windows from now.
create function pg_temp.pass(n integer, step integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':'
         || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s
   where s.device_id = pg_temp.dev(n)
$$;
create function pg_temp.scan(tok text, n integer, step integer default 0) returns jsonb language sql as $$
  select public.staff_scan(tok, pg_temp.pass(n, step))
$$;
-- The old call, then the call with an event.
create function pg_temp.rec(tok text, n integer, drinks integer, step integer default 0)
returns jsonb language sql as $$
  select public.staff_record_visit(tok, pg_temp.pass(n, step), drinks)
$$;
create function pg_temp.rec_ev(tok text, n integer, drinks integer, e integer, step integer default 0)
returns jsonb language sql as $$
  select public.staff_record_visit(tok, pg_temp.pass(n, step), drinks, pg_temp.ev(e))
$$;
-- "attendance,xp,reason" of a result.
create function pg_temp.got_event(r jsonb) returns text language sql as $$
  select concat_ws(',', r -> 'event' ->> 'attendance', r -> 'event' ->> 'xp',
                   coalesce(r -> 'event' ->> 'no_xp_reason', 'none'))
$$;
create function pg_temp.attended(n integer) returns integer language sql as $$
  select count(*)::integer from public.event_attendance where user_id = pg_temp.uid(n)
$$;
create function pg_temp.total(n integer) returns integer language sql as $$
  select coalesce((select xp from public.season_totals where user_id = pg_temp.uid(n)), 0)
$$;
create function pg_temp.counts() returns text language sql as $$
  select concat_ws(',',
    (select count(*) from public.visits), (select count(*) from private.visit_results),
    (select count(*) from public.cards), (select count(*) from public.punch_ledger),
    (select count(*) from public.xp_ledger), (select count(*) from public.season_totals),
    (select count(*) from public.event_attendance))
$$;

-- Fixtures: invented customers 1 to 30, each with one phone. Brand 1 has cafés 1 and 2, brand 2
-- has café 3. Customer 20 is the community's organiser, 21 its co-host, 22 a barista at café 1.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230013000' || lpad(n::text, 2, '0') from generate_series(1, 30) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 30) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 30) n;

insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  (pg_temp.brand(1), 'Host Brand', 6, '6 punches = 1 free drink', 20),
  (pg_temp.brand(2), 'Other Brand', 8, '8 punches = 1 free drink', 20);
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), pg_temp.brand(b), 'Test Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live'
  from (values (1, 1), (2, 1), (3, 2)) t(n, b);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.staff(1), pg_temp.cafe(1), 'Bilal', 'barista', null),
  (pg_temp.staff(2), pg_temp.cafe(2), 'Kamran', 'barista', null),
  (pg_temp.staff(3), pg_temp.cafe(3), 'Zoya', 'barista', null),
  (pg_temp.staff(4), pg_temp.cafe(1), 'Hina', 'barista', pg_temp.uid(22));
insert into public.counter_devices (id, cafe_id)
select ('e7130000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(n) from generate_series(1, 3) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-e' || n), ('e7130000-0000-4000-8000-00000000000' || n)::uuid,
       pg_temp.cafe(n), pg_temp.staff(n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;

insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a1300000-0000-4000-8000-000000000001', 'Scan Readers', 'scan-readers', 'Book circle', 'Books',
   'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  ('a1300000-0000-4000-8000-000000000001', pg_temp.uid(20), 'organiser', 'Organiser'),
  ('a1300000-0000-4000-8000-000000000001', pg_temp.uid(21), 'co-host', 'Co-host');

-- 1 is on. 2 opens this moment and 3 ends this moment; 4 opens in a second and 5 ended a second
-- ago. 6 is at café 3. 7 is only requested and 8 cancelled. 9 has 4 places, 3 of them taken.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.ev(n), 'a1300000-0000-4000-8000-000000000001', pg_temp.cafe(c), 'Evening ' || n,
       now() + s, now() + e, cap, st::public.event_status
  from (values
    (1, 1, interval '-1 hour', interval '1 hour', 40, 'confirmed'),
    (2, 1, interval '30 minutes', interval '2 hours', 40, 'confirmed'),
    (3, 1, interval '-2 hours', interval '0', 40, 'confirmed'),
    (4, 1, interval '30 minutes 1 second', interval '2 hours', 40, 'confirmed'),
    (5, 1, interval '-2 hours', interval '-1 second', 40, 'confirmed'),
    (6, 3, interval '-1 hour', interval '1 hour', 40, 'confirmed'),
    (7, 1, interval '-1 hour', interval '1 hour', 40, 'requested'),
    (8, 1, interval '-1 hour', interval '1 hour', 40, 'cancelled'),
    (9, 1, interval '-10 minutes', interval '1 hour', 4, 'confirmed')
  ) t(n, c, s, e, cap, st);
update public.events set walk_ins = true;
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.ev(1), pg_temp.uid(1), 'going'), (pg_temp.ev(1), pg_temp.uid(8), 'cancelled'),
  (pg_temp.ev(9), pg_temp.uid(10), 'going'), (pg_temp.ev(9), pg_temp.uid(11), 'going'),
  (pg_temp.ev(9), pg_temp.uid(12), 'going');

-- Who may call and read ---------------------------------------------------------
select ok(has_function_privilege('anon', 'public.staff_record_visit(text, text, integer, uuid)', 'execute'),
  'the counter phone can record with an event');
select ok(not has_function_privilege('anon', 'private.event_opens_at(public.events)', 'execute')
      and not has_function_privilege('authenticated',
        'private.record_visit_core(public.cafes, public.brands, uuid, uuid, text, uuid, bigint, integer, uuid)', 'execute'),
  'no client role can call the helpers');
select ok((select relrowsecurity from pg_class where oid = 'public.event_attendance'::regclass),
  'RLS is on for event_attendance');

-- The preview -------------------------------------------------------------------
select pg_temp.keep('s1', pg_temp.scan('tok-e1', 1));
select is((select jsonb_agg(e ->> 'title') from jsonb_array_elements(pg_temp.j('s1') -> 'events') e),
  '["Evening 3", "Evening 1", "Evening 9", "Evening 2"]'::jsonb,
  'scan: only confirmed events here and inside the window, both edges included, by start');
select is(pg_temp.j('s1') -> 'events' -> 1,
  jsonb_build_object('id', pg_temp.ev(1), 'title', 'Evening 1', 'community_name', 'Scan Readers',
    'starts_at', now() - interval '1 hour', 'ends_at', now() + interval '1 hour',
    'going', true, 'attended', false, 'has_room', true, 'perk', 'none', 'can_check_in', true, 'reason', null),
  'scan: an event the customer is Going to');
select is(pg_temp.scan('tok-e1', 8) -> 'events' -> 1 ->> 'going', 'false', 'scan: a cancelled RSVP is not Going');
select is(pg_temp.scan('tok-e2', 1) -> 'events', '[]'::jsonb, 'scan: no event at this café, an empty list');

-- With drinks -------------------------------------------------------------------
select pg_temp.keep('r1', pg_temp.rec_ev('tok-e1', 1, 2, 1));
select is(pg_temp.j('r1') ->> 'status', 'recorded', 'Going, 2 drinks: recorded');
select is(pg_temp.j('r1') -> 'event',
  jsonb_build_object('id', pg_temp.ev(1), 'title', 'Evening 1', 'community_name', 'Scan Readers',
    'attendance', true, 'bonus_punches', 0, 'xp', 30, 'no_xp_reason', null), 'it returns the event, attendance and XP');
select is(pg_temp.j('r1') -> 'xp', '{"drinks": 20, "first_visit": 40, "event": 30}'::jsonb, 'XP by source');
select is(pg_temp.j('r1') ->> 'xp_added', '90', 'XP added is all three');
select is(pg_temp.total(1), 90, 'the season total has all three');
select is(pg_temp.j('r1') -> 'card' ->> 'punches', '2', 'the drinks are punched as usual');
select ok(exists (select 1 from public.event_attendance a join public.visits v on v.id = a.visit_id
    where a.user_id = pg_temp.uid(1) and v.id = pg_temp.vid('r1')
      and a.event_id = pg_temp.ev(1) and v.event_id = pg_temp.ev(1)),
  'the attendance and the visit name each other');
select is(pg_temp.scan('tok-e1', 1, 1) -> 'events' -> 1 ->> 'attended', 'true', 'scan: now shown as attended');

-- The same code window again
select pg_temp.keep('counts', to_jsonb(pg_temp.counts()));
select is(pg_temp.rec_ev('tok-e1', 1, 2, 1), pg_temp.j('r1') || '{"repeat": true}',
  'the same code again: the first result, with the attendance');
select is(pg_temp.rec('tok-e1', 1, 2), pg_temp.j('r1') || '{"repeat": true}',
  'and again without the event: still the first result');
select is(pg_temp.counts(), pg_temp.j('counts') #>> '{}', 'a repeat writes nothing');

-- 0 drinks ----------------------------------------------------------------------
select pg_temp.keep('r3', pg_temp.rec_ev('tok-e1', 3, 0, 1));
select is(pg_temp.got_event(pg_temp.j('r3')), 'true,30,none', 'a walk-in with 0 drinks: attendance and XP');
select ok(pg_temp.j('r3') ->> 'punches_added' = '0' and pg_temp.j('r3') -> 'card' ->> 'punches' = '0'
      and not exists (select 1 from public.cards where user_id = pg_temp.uid(3))
      and not exists (select 1 from public.punch_ledger where user_id = pg_temp.uid(3)),
  '0 drinks: no punch and no card');
select throws_ok($$ select pg_temp.rec('tok-e1', 4, 0) $$, '22023', 'drinks must be at least 1',
  '0 drinks without an event is refused, old call');
select throws_ok($$ select public.staff_record_visit('tok-e1', pg_temp.pass(4), 0, null) $$, '22023', null,
  '0 drinks without an event is refused, new call');
select throws_ok($$ select pg_temp.rec_ev('tok-e1', 4, -1, 1) $$, '22023', null, 'below 0 is refused with an event');

-- Once per event ------------------------------------------------------------------
select pg_temp.keep('counts', to_jsonb(pg_temp.counts()));
select is(pg_temp.rec_ev('tok-e1', 3, 0, 1, 1), '{"status": "already_attended"}'::jsonb,
  'already marked, 0 drinks: nothing to record');
select is(pg_temp.counts(), pg_temp.j('counts') #>> '{}', 'and nothing is written');
select pg_temp.keep('r3b', pg_temp.rec_ev('tok-e1', 3, 1, 1, 1));
select is(pg_temp.got_event(pg_temp.j('r3b')), 'false,0,already_attended',
  'already marked, 1 drink: the drink is recorded, no second attendance or XP');
select is(pg_temp.j('r3b') -> 'xp' ->> 'drinks', '10', 'and the drink earns its own XP');
select is(pg_temp.attended(3), 1, 'one attendance row');
select throws_ok(
  $$ insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
     select user_id, season_id, city, delta, source, source_id from public.xp_ledger
      where user_id = pg_temp.uid(3) and source = 'event' $$,
  '23505', null, 'the ledger itself refuses a second award');

-- The window ------------------------------------------------------------------------
select is(pg_temp.rec_ev('tok-e1', 4, 0, 4),
  jsonb_build_object('status', 'event_outside_window', 'opens_at', now() + interval '1 second',
    'ends_at', now() + interval '2 hours'), 'a second before it opens: refused');
select is(pg_temp.rec_ev('tok-e1', 4, 1, 5) ->> 'status', 'event_outside_window', 'a second after the end: refused');

-- Both edges, and at most 2 events a day ---------------------------------------------
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 2, 0, 2, -1)), 'true,30,none', 'exactly 30 minutes before: counts');
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 2, 0, 3)), 'true,30,none', 'exactly at the end: counts');
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 2, 0, 1, 1)), 'true,0,daily_limit',
  'the third event of the day: attendance, no XP');
select is(pg_temp.attended(2), 3, 'all three attendances are there');
select is(pg_temp.total(2), 100, 'a first visit and two events');
select is(pg_temp.scan('tok-e1', 2, 1) ->> 'xp_drinks_left', '3',
  'visits with 0 drinks do not use up the day''s check-ins');

-- Refusals write nothing ----------------------------------------------------------------
select pg_temp.keep('counts', to_jsonb(pg_temp.counts()));
select is(pg_temp.rec_ev('tok-e1', 4, 1, 6), '{"status": "event_not_here"}'::jsonb, 'an event at another café');
select is(pg_temp.rec_ev('tok-e1', 4, 1, 99), '{"status": "event_not_here"}'::jsonb, 'no such event');
select is(pg_temp.rec_ev('tok-e1', 4, 1, 7), '{"status": "event_not_confirmed"}'::jsonb, 'a requested event');
select is(pg_temp.rec_ev('tok-e1', 4, 1, 8), '{"status": "event_not_confirmed"}'::jsonb, 'a cancelled event');
select is(pg_temp.rec_ev('tok-e1', 22, 0, 1), '{"status": "staff_here"}'::jsonb,
  'the host café''s staff: the visit is refused, so no attendance and no XP');
select is(pg_temp.rec_ev('tok-e1', 4, 21, 1) ->> 'status', 'too_many_drinks', 'the drinks limit still holds');
select is(pg_temp.counts(), pg_temp.j('counts') #>> '{}', 'none of them wrote anything');

-- Room ----------------------------------------------------------------------------------
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 13, 0, 9)), 'true,30,none', 'a walk-in takes the last place');
select is((select public.places_left(e) from public.events e where e.id = pg_temp.ev(9)), 0,
  'places left counts the walk-in');
select is(pg_temp.scan('tok-e1', 14) -> 'events' -> 2 ->> 'has_room', 'false', 'scan: no room for a walk-in');
select is(pg_temp.rec_ev('tok-e1', 14, 0, 9), '{"status": "not_on_list"}'::jsonb, 'the next walk-in is refused');
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 14, 1, 9)), 'false,0,not_on_list', 'and has only the drink');
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 10, 0, 9)), 'true,30,none', 'someone Going still gets in');

-- Organisers ------------------------------------------------------------------------------
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 20, 1, 1)), 'true,0,organiser', 'the organiser: attendance, no XP for it');
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 21, 0, 1)), 'true,0,organiser', 'a co-host: the same');

-- Undo ---------------------------------------------------------------------------------------
select pg_temp.keep('r5', pg_temp.rec_ev('tok-e1', 5, 1, 1));
select pg_temp.keep('u5', public.staff_undo_visit('tok-e1', pg_temp.vid('r5')));
select ok(pg_temp.j('u5') ->> 'status' = 'undone' and pg_temp.j('u5') ->> 'xp_removed' = '80'
      and pg_temp.j('u5') -> 'event' = jsonb_build_object('id', pg_temp.ev(1), 'title', 'Evening 1'),
  'undo: takes back the drink, first visit and event XP, and names the event');
select ok(pg_temp.attended(5) = 0 and pg_temp.total(5) = 0
      and (select sum(delta) from public.xp_ledger where user_id = pg_temp.uid(5)) = 0,
  'undo: no attendance, no XP left');
select is(pg_temp.rec_ev('tok-e1', 5, 1, 1), '{"status": "undone"}'::jsonb, 'undo: the code stays used');
select is(pg_temp.got_event(pg_temp.rec_ev('tok-e1', 5, 0, 1, 1)), 'true,30,none',
  'undo: the next code marks them again, with XP');
select is(pg_temp.total(5), 70, 'undo: and the total is right');

select pg_temp.keep('r6', pg_temp.rec_ev('tok-e1', 6, 0, 1));
select ok(public.staff_undo_visit('tok-e1', pg_temp.vid('r6')) ->> 'punches_removed' = '0'
      and pg_temp.attended(6) = 0 and pg_temp.total(6) = 0, 'undo: a visit with 0 drinks');

select pg_temp.keep('r7', pg_temp.rec('tok-e1', 7, 1));
select pg_temp.keep('r7b', pg_temp.rec_ev('tok-e1', 7, 0, 1, 1));
select is(public.staff_undo_visit('tok-e1', pg_temp.vid('r7')), '{"status": "not_latest"}'::jsonb,
  'undo: a later visit with 0 drinks comes first');
select is(public.staff_undo_visit('tok-e1', pg_temp.vid('r7b')) ->> 'status', 'undone', 'undo: that one');
select ok(not (public.staff_undo_visit('tok-e1', pg_temp.vid('r7')) ? 'event') and pg_temp.total(7) = 0,
  'undo: then the first, whose answer names no event');

-- The old call ----------------------------------------------------------------------------------
select pg_temp.keep('r9', pg_temp.rec('tok-e1', 9, 1));
select ok(not (pg_temp.j('r9') ? 'event') and pg_temp.j('r9') -> 'xp' = '{"drinks": 10, "first_visit": 40}'::jsonb
      and pg_temp.attended(9) = 0,
  'without an event id nothing changes, even while an event is on');

-- Reading ----------------------------------------------------------------------------------------
grant execute on all functions in schema pg_temp to anon, authenticated;
select pg_temp.login(2);
select is((select count(*)::integer from public.event_attendance), 0, 'a person reads no row, which would say which event it is');
select throws_ok($$ insert into public.event_attendance (event_id, user_id, visit_id)
    values (pg_temp.ev(9), pg_temp.uid(2), gen_random_uuid()) $$, '42501', null, 'nobody adds a row directly');
select throws_ok($$ delete from public.event_attendance $$, '42501', null, 'nobody deletes a row directly');
reset role;
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.event_attendance $$, '42501', null, 'signed out: no reading');
reset role;

-- An account goes with its attendance ----------------------------------------------------------------
select lives_ok($$ delete from auth.users where id = pg_temp.uid(3) $$, 'an account with attendance can be deleted');
select is(pg_temp.attended(3), 0, 'and its attendance goes with it');

select * from finish();
rollback;
