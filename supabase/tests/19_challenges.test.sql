-- Challenges: progress and the single payment from real counter visits, undo, dates, staff, the
-- reads and who may write. now() stands still in a test, so a challenge that starts now has started.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.keep(k text, v jsonb) returns void language sql as $$
  select set_config('caffe_test.' || k, v::text, true)
$$;
create function pg_temp.j(k text) returns jsonb language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')::jsonb
$$;
create function pg_temp.vid(k text) returns uuid language sql as $$
  select (pg_temp.j(k) ->> 'visit_id')::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('19000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d1900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c1900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b1900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f1900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.ch(n integer) returns uuid language sql immutable as $$
  select ('ca190000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- A visit by customer n at café c with the pass `step` windows from now, and its undo.
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':'
         || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.dev(n)
$$;
create function pg_temp.rec(c integer, n integer, step integer, drinks integer default 1)
returns jsonb language sql as $$
  select public.staff_record_visit('tok-19-' || c, pg_temp.pass(n, step), drinks)
$$;
create function pg_temp.undo(c integer, k text) returns jsonb language sql as $$
  select public.staff_undo_visit('tok-19-' || c, pg_temp.vid(k))
$$;
-- A visit in the past, `days` days ago at a time of day in Lahore, with nothing it earned.
create function pg_temp.past(c integer, n integer, days integer, t interval) returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, method, created_at)
  values (pg_temp.uid(n), pg_temp.cafe(c), pg_temp.staff(c), 1, 'phone',
          (date_trunc('day', now() at time zone 'Asia/Karachi') - days * interval '1 day' + t)
            at time zone 'Asia/Karachi')
$$;

-- "done,xp paid,complete" of a person in a challenge, or "none".
create function pg_temp.prog(n integer, c integer) returns text language sql as $$
  select coalesce((
    select concat_ws(',', p.done, p.xp_paid, p.completed_at is not null)
      from public.challenge_progress p
     where p.user_id = pg_temp.uid(n) and p.challenge_id = pg_temp.ch(c)), 'none')
$$;
-- The season total, after checking that it is the ledger's sum.
create function pg_temp.total(n integer) returns integer language sql as $$
  select case when t.xp = l.xp then t.xp else -1 end
    from (select coalesce(sum(xp), 0)::integer as xp from public.season_totals where user_id = pg_temp.uid(n)) t,
         (select coalesce(sum(delta), 0)::integer as xp from public.xp_ledger where user_id = pg_temp.uid(n)) l
$$;
-- Only these challenges run.
create function pg_temp.only(variadic n integer[] default '{}') returns void language sql as $$
  update public.challenges set active = id in (select pg_temp.ch(x) from unnest(n) x)
   where id::text like 'ca190000%'
$$;

-- Fixtures: a city of its own. Brand 1 has cafés 1 (North) and 2 (South), brand 2 café 3 (North),
-- brand 3 cafés 4 (East) and 5 (West, a draft). Customer 7 is a barista at café 1, 30 an admin.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230019000' || lpad(n::text, 2, '0') from generate_series(1, 30) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.admins (user_id) values (pg_temp.uid(30));
insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 30) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 30) n;
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan)
select pg_temp.brand(n), 'Challenge Brand ' || n, 6, '6 punches = 1 free drink', 20 from generate_series(1, 3) n;
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status, hours)
select true, pg_temp.cafe(n), pg_temp.brand(b), 'Test Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, a, 'Testpur', st::public.cafe_status, h::jsonb
  from (values
    (1, 1, 'North', 'live', '{"mon": [["08:00", "23:00"]], "tue": [["10:00", "23:00"]]}'),
    (2, 1, 'South', 'live', '{}'),
    (3, 2, 'North', 'live', '{"mon": [["09:00", "23:00"]]}'),
    (4, 3, 'East', 'live', '{"sat": [["07:30", "22:00"]]}'),
    (5, 3, 'West', 'draft', '{"mon": [["07:00", "22:00"]]}')) t(n, b, a, st, h);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id)
select pg_temp.staff(n), pg_temp.cafe(n), 'Bilal', 'barista', null from generate_series(1, 4) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id)
values (pg_temp.staff(9), pg_temp.cafe(1), 'Hina', 'barista', pg_temp.uid(7));
insert into public.counter_devices (id, cafe_id)
select ('e7190000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(n) from generate_series(1, 4) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-19-' || n), ('e7190000-0000-4000-8000-00000000000' || n)::uuid,
       pg_temp.cafe(n), pg_temp.staff(n), now(), now() + interval '12 hours' from generate_series(1, 4) n;

-- The seed ------------------------------------------------------------------------
select is((select string_agg(c.kind, ',' order by c.id) from public.challenges c join public.seasons s on s.id = c.season_id
            where s.city = 'Lahore'), 'neighbourhoods,new_cafes,early', 'the seed has one challenge of each kind');

-- Creating a challenge --------------------------------------------------------------
select pg_temp.login(1);
select throws_ok($$ select public.create_challenge('Testpur', 'new_cafes', '{"goal": 3}', 'T', 'T', 100) $$,
  '42501', null, 'a customer cannot create a challenge');
select pg_temp.login(30);
select lives_ok($$ select pg_temp.keep('made', to_jsonb(public.create_challenge('Testpur', 'early',
  '{"goal": 3, "before_minutes": 540}', ' Three early check-ins ', 'Early', 80))) $$, 'an admin can');
select throws_ok(format($$ select public.create_challenge('Testpur', %L, %L, 'T', 'T', 100) $$, k, p), '22023',
  'this kind of challenge does not take these params', k || ' refuses ' || p)
  from (values ('drinks', '{"goal": 3}'), ('new_cafes', '{}'), ('new_cafes', '{"goal": 0}'), ('new_cafes', '{"goal": 32}'),
    ('new_cafes', '{"goal": "3"}'), ('new_cafes', '{"goal": 2.5}'), ('new_cafes', '[3]'),
    ('neighbourhoods', '{"goal": 3, "before_minutes": 540}'), ('early', '{"goal": 3}'),
    ('early', '{"goal": 3, "before_minutes": 1441}')) t(k, p);
select throws_ok($$ select public.create_challenge('Testpur', 'new_cafes', null, 'T', 'T', 100) $$, '22023', null, 'no params');
select throws_ok($$ select public.create_challenge('Testpur', 'new_cafes', '{"goal": 3}', ' ', 'T', 100) $$, '22023', null, 'no title');
select throws_ok($$ select public.create_challenge('Testpur', 'new_cafes', '{"goal": 3}', 'T', 'T', 0) $$, '22023', null, 'no XP');
select throws_ok($$ select public.create_challenge('Nowhere', 'new_cafes', '{"goal": 3}', 'T', 'T', 100) $$, '22023', null,
  'a city with no live café');
select throws_ok($$ select public.create_challenge('Testpur', 'new_cafes', '{"goal": 3}', 'T', 'T', 100,
  now() - interval '1 second') $$, '22023', null, 'a start in the past');
select throws_ok($$ select public.create_challenge('Testpur', 'new_cafes', '{"goal": 3}', 'T', 'T', 100,
  null, now() + interval '32 days') $$, '22023', null, 'an end after the season');
select lives_ok($$ select pg_temp.keep('next', to_jsonb(public.create_challenge('Testpur', 'new_cafes', '{"goal": 3}',
  'Next month', 'Next month', 100, (date_trunc('month', now() at time zone 'Asia/Karachi') + interval '1 month')
    at time zone 'Asia/Karachi'))) $$, 'a start next month');
reset role;
select ok((select c.goal = 3 and c.title = 'Three early check-ins' and c.active and c.starts_at = now()
             and c.ends_at = s.ends_at and s.id = private.season_for('Testpur', now())
             from public.challenges c join public.seasons s on s.id = c.season_id
            where c.id = (pg_temp.j('made') #>> '{}')::uuid), 'it starts now and ends with this season');
select ok((select s.starts_at = c.starts_at and s.starts_at > now()
             from public.challenges c join public.seasons s on s.id = c.season_id
            where c.id = (pg_temp.j('next') #>> '{}')::uuid), 'the other belongs to next month''s season');
select throws_ok($$ insert into public.challenges (season_id, kind, params, title, short_title, xp, starts_at, ends_at)
  select season_id, 'early', '{"goal": 1}', 'T', 'T', 1, starts_at, ends_at from public.challenges limit 1 $$,
  '23514', null, 'the table refuses bad params too');
delete from public.challenges where id = (pg_temp.j('made') #>> '{}')::uuid;

-- 1 neighbourhoods, 2 new cafés, 3 early before 9, 4 any time of day but on 2 days. 5 starts in an
-- hour, 6 ended this moment, 7 is an earlier month's and 8 another city's, both with dates that fit.
insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at, active)
select pg_temp.ch(n), private.season_for(city, now() - ago), k, p::jsonb, 'Challenge ' || n, 'Short ' || n,
       xp, now() + a, now() + b, false
  from (values
    (1, 'Testpur', interval '0', 'neighbourhoods', '{"goal": 2}', 150, interval '0', interval '1 day'),
    (2, 'Testpur', interval '0', 'new_cafes', '{"goal": 3}', 100, interval '0', interval '1 day'),
    (3, 'Testpur', interval '0', 'early', '{"goal": 3, "before_minutes": 540}', 80, interval '-10 days', interval '1 day'),
    (4, 'Testpur', interval '0', 'early', '{"goal": 2, "before_minutes": 1440}', 70, interval '-10 days', interval '1 day'),
    (5, 'Testpur', interval '0', 'neighbourhoods', '{"goal": 1}', 10, interval '1 hour', interval '1 day'),
    (6, 'Testpur', interval '0', 'neighbourhoods', '{"goal": 1}', 10, interval '-1 day', interval '0'),
    (7, 'Testpur', interval '35 days', 'neighbourhoods', '{"goal": 1}', 10, interval '-1 day', interval '1 day'),
    (8, 'Otherpur', interval '0', 'neighbourhoods', '{"goal": 1}', 10, interval '-1 day', interval '1 day')
  ) t(n, city, ago, k, p, xp, a, b);

-- Neighbourhoods, and the single payment ----------------------------------------------
select pg_temp.only(1);
select pg_temp.keep('a1', pg_temp.rec(1, 1, -1, 2));
select is(pg_temp.j('a1') -> 'xp', '{"drinks": 20, "first_visit": 40}'::jsonb, 'nothing completed: the result is as before');
select ok(not pg_temp.j('a1') ? 'challenges', 'and names no challenge');
select is(pg_temp.prog(1, 1), '1,0,f', 'a first neighbourhood is one step');
select is(pg_temp.rec(3, 1, 0) ->> 'xp_added', '50', 'another café in the same neighbourhood');
select is(pg_temp.prog(1, 1), '1,0,f', 'is no step');
select pg_temp.keep('a3', pg_temp.rec(2, 1, 1));
select is(pg_temp.j('a3') -> 'challenges',
  jsonb_build_array(jsonb_build_object('id', pg_temp.ch(1), 'title', 'Challenge 1', 'xp', 150)),
  'the second neighbourhood completes it, and the result says so');
select is(pg_temp.j('a3') -> 'xp', '{"drinks": 10, "challenges": 150, "first_visit": 40}'::jsonb, 'with its XP by source');
select is(pg_temp.j('a3') ->> 'xp_added', '200', 'included in XP added');
select is(pg_temp.prog(1, 1), '2,150,t', 'progress is complete and paid');
select is(pg_temp.total(1), 310, 'the season total has it');
select is((select concat_ws(',', delta, source_id, visit_id, cafe_id) from public.xp_ledger
            where user_id = pg_temp.uid(1) and source = 'challenge'),
  concat_ws(',', 150, concat_ws(':', pg_temp.ch(1), pg_temp.uid(1), 0), pg_temp.vid('a3'), pg_temp.cafe(2)),
  'one ledger row, keyed by challenge and person, on the visit that completed it');
select is(pg_temp.rec(2, 1, 1), pg_temp.j('a3') || '{"repeat": true}', 'the same code again: the first result');
select is(private.update_challenges(pg_temp.uid(1), 'Testpur', now()), '[]'::jsonb, 'counting again pays nothing');
select is(private.update_challenges(pg_temp.uid(1), 'Testpur', now(), true), '[]'::jsonb, 'nor does counting as an undo does');
select is(pg_temp.total(1), 310, 'the total has not moved');
select throws_ok(
  $$ insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
     select user_id, season_id, city, delta, source, source_id from public.xp_ledger
      where user_id = pg_temp.uid(1) and source = 'challenge' $$,
  '23505', null, 'the ledger itself refuses a second award');
select pg_temp.rec(1, 2, -1), pg_temp.rec(2, 2, 0);
select ok(not pg_temp.rec(4, 2, 1) ? 'challenges', 'a third neighbourhood after completing');
select is(pg_temp.prog(2, 1) || '/' || pg_temp.total(2), '2,150,t/300', 'pays nothing more');

-- Undo ----------------------------------------------------------------------------------
select pg_temp.keep('c1', pg_temp.rec(1, 3, 0));
select is(pg_temp.undo(1, 'c1') ->> 'xp_removed', '50', 'undo before completion');
select is(pg_temp.prog(3, 1) || '/' || pg_temp.total(3), 'none/0', 'takes the step back');

select pg_temp.keep('d1', pg_temp.rec(1, 4, -1));
select pg_temp.keep('d2', pg_temp.rec(2, 4, 0));
select is(pg_temp.undo(2, 'd2') ->> 'xp_removed', '200', 'undo of the visit that completed it takes the challenge XP too');
select is(pg_temp.prog(4, 1) || '/' || pg_temp.total(4), '1,0,f/50', 'and leaves the first step');
select pg_temp.keep('d3', pg_temp.rec(4, 4, 1));
select is(pg_temp.prog(4, 1) || '/' || pg_temp.total(4), '2,150,t/250', 'completing it again pays again');
select is((select count(*) from public.xp_ledger where user_id = pg_temp.uid(4) and source = 'challenge'
              and source_id like '%:1'), 1::bigint, 'as the second award');

select pg_temp.keep('e1', pg_temp.rec(1, 5, -1));
select pg_temp.keep('e2', pg_temp.rec(4, 5, 0));
select is(pg_temp.undo(1, 'e1') ->> 'xp_removed', '200', 'undo of an earlier visit it stood on takes it back too');
select is(pg_temp.prog(5, 1) || '/' || pg_temp.total(5), '1,0,f/50', 'with the later visit''s step left');
select is(pg_temp.undo(4, 'e2') ->> 'xp_removed', '50', 'undo of the later visit does not take the challenge back twice');
select is(pg_temp.prog(5, 1) || '/' || pg_temp.total(5), 'none/0', 'and nothing is left');

select pg_temp.keep('f1', pg_temp.rec(1, 6, -1));
select pg_temp.keep('f2', pg_temp.rec(4, 6, 0));
select pg_temp.keep('f3', pg_temp.rec(2, 6, 1));
select is(pg_temp.undo(4, 'f2') ->> 'xp_removed', '50', 'undo when later visits still reach the goal: the challenge stays paid');
select is(pg_temp.prog(6, 1) || '/' || pg_temp.total(6), '2,150,t/250', 'complete, with the XP once');
select is((select x.visit_id from public.xp_ledger x where x.user_id = pg_temp.uid(6) and x.source = 'challenge'
              and not exists (select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text)),
  pg_temp.vid('f3'), 'now on the visit that completes it');

select pg_temp.keep('g1', pg_temp.rec(1, 17, -1));
select pg_temp.only();
select pg_temp.undo(1, 'g1');
select is(pg_temp.prog(17, 1), 'none', 'undo takes the step back after the challenge was taken off');
select pg_temp.only(1);

-- Staff, and a guest at an event -----------------------------------------------------------
select is(pg_temp.rec(1, 7, 0), '{"status": "staff_here"}'::jsonb, 'staff at their own café: refused');
select is(pg_temp.prog(7, 1), 'none', 'so no step');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a1900000-0000-4000-8000-000000000001', 'Step Readers', 'step-readers', 'Book circle', 'Books', 'North', 'Weekly');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  ('e1900000-0000-4000-8000-000000000001', 'a1900000-0000-4000-8000-000000000001', pg_temp.cafe(2), 'Evening',
   now(), now() + interval '1 hour', 10, 'confirmed');
insert into private.event_perks (event_id, cafe_id, perk) values ('e1900000-0000-4000-8000-000000000001', pg_temp.cafe(2), 'double_punch');
select pg_temp.rec(1, 8, -1);
insert into public.event_attendance (event_id, user_id) values ('e1900000-0000-4000-8000-000000000001', pg_temp.uid(8));
select is((select concat_ws(' ', r ->> 'punches_added', r -> 'xp') from public.staff_record_visit('tok-19-2', pg_temp.pass(8, 0), 1) r),
  '2 {"drinks": 10, "challenges": 150, "first_visit": 40}', 'one drink with a double punch at an event counts as one drink');

-- New cafés ----------------------------------------------------------------------------------
select pg_temp.only(2);
select pg_temp.rec(1, 9, -1), pg_temp.rec(3, 9, 0);
select is(pg_temp.prog(9, 2), '2,0,f', 'new cafés: two steps, whatever the neighbourhood');
select is(pg_temp.rec(2, 9, 1) -> 'xp' ->> 'challenges', '100', 'the third pays');
select pg_temp.past(3, 10, 1, '12 hours');
select pg_temp.rec(1, 10, -1), pg_temp.rec(1, 10, 0), pg_temp.rec(3, 10, 1);
select is(pg_temp.prog(10, 2), '1,0,f', 'the same café twice is one step, and a café visited before is none');

-- Early ----------------------------------------------------------------------------------------
select pg_temp.past(1, 11, 3, '8 hours 59 minutes');
select pg_temp.past(3, 11, 3, '8 hours 30 minutes');
select pg_temp.past(1, 11, 2, '9 hours');
select pg_temp.past(1, 11, 1, '0 hours');
select pg_temp.past(1, 11, 20, '8 hours');
select is((select string_agg(concat_ws(' ', t.n, to_char(t.at at time zone 'Asia/Karachi', 'HH24:MI'), t.cafe_id = pg_temp.cafe(3)), ', '
                     order by t.n)
             from public.challenges c cross join lateral private.challenge_steps(c, pg_temp.uid(11)) t where c.id = pg_temp.ch(3)),
  '1 08:30 t, 2 00:00 f', 'early: one step a day, before the time, inside the challenge''s dates');
select pg_temp.only(4);
select pg_temp.rec(1, 12, -1), pg_temp.rec(3, 12, 0);
select is(pg_temp.prog(12, 4), '1,0,f', 'two check-ins on one day are one step');
select pg_temp.past(1, 13, 1, '10 hours');
select is(pg_temp.rec(3, 13, 0) -> 'xp' ->> 'challenges', '70', 'a second day completes it');

-- Dates and seasons ------------------------------------------------------------------------------
select pg_temp.only(5, 6, 7, 8);
select pg_temp.rec(1, 15, 0);
select is((select count(*) from public.challenge_progress where user_id = pg_temp.uid(15)), 0::bigint,
  'not started, ended, another season, another city: no step');
select is(pg_temp.total(15), 50, 'and no XP');

-- The reads -----------------------------------------------------------------------------------------
select pg_temp.only(1, 2, 5, 6, 7, 8);
select pg_temp.rec(1, 16, -1), pg_temp.rec(2, 16, 0);
select pg_temp.login(16);
select pg_temp.keep('mine', public.my_challenges('Testpur'));
select is((select jsonb_agg(c ->> 'title') from jsonb_array_elements(pg_temp.j('mine') -> 'challenges') c),
  '["Challenge 2", "Challenge 1"]'::jsonb, 'only running ones, the finished one last');
select is(pg_temp.j('mine') - 'challenges', jsonb_build_object(
    'season', to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM'), 'city', 'Testpur', 'xp_earned', 150,
    'starts_at', date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi',
    'ends_at', (date_trunc('month', now() at time zone 'Asia/Karachi') + interval '1 month') at time zone 'Asia/Karachi'),
  'with the season and the XP earned');
select is(pg_temp.j('mine') -> 'challenges' -> 0, jsonb_build_object(
    'id', pg_temp.ch(2), 'kind', 'new_cafes', 'title', 'Challenge 2', 'short_title', 'Short 2', 'xp', 100,
    'done', 2, 'goal', 3, 'unit', 'cafés', 'unit_one', 'café', 'completed_at', null, 'xp_paid', 0,
    'starts_at', now(), 'ends_at', now() + interval '1 day'), 'one challenge as 11.3 lists it');
select is(public.my_challenges('Nowhere') -> 'challenges', '[]'::jsonb, 'a city with none: an empty list');
select pg_temp.keep('one', public.challenge_detail(pg_temp.ch(2)));
select is((select jsonb_agg(concat_ws(',', c ->> 'name', c ->> 'done', c ->> 'counts')) from jsonb_array_elements(pg_temp.j('one') -> 'cafes') c),
  '["Test Café 1,true,false", "Test Café 2,true,false", "Test Café 3,false,true", "Test Café 4,false,true"]'::jsonb,
  'one challenge: the cafés done, then the live ones that still count');
select is(pg_temp.j('one') -> 'steps' -> 1, jsonb_build_object('n', 2, 'key', pg_temp.cafe(2)::text, 'cafe_id', pg_temp.cafe(2),
    'cafe_name', 'Test Café 2', 'area', 'South', 'at', now()), 'and each step with where and when');
select is((select jsonb_agg(concat_ws(',', c ->> 'name', c ->> 'done', c ->> 'counts')) from jsonb_array_elements(
    public.challenge_detail(pg_temp.ch(1)) -> 'cafes') c),
  '["Test Café 1,true,false", "Test Café 2,true,false"]'::jsonb, 'once complete no café still counts');
select is(public.challenge_detail(pg_temp.ch(99)), null, 'no such challenge: null');
select is(public.challenge_detail(pg_temp.ch(5)), null, 'not started: null');
select results_eq($$ select cafe_id, challenge_id, short_title, steps_left from public.my_challenge_cafes('Testpur') $$,
  $$ values (pg_temp.cafe(3), pg_temp.ch(2), 'Short 2'::text, 1), (pg_temp.cafe(4), pg_temp.ch(2), 'Short 2'::text, 1) $$,
  'the map: the cafés of unfinished challenges only');
select is((select count(*) from public.challenge_progress), 2::bigint, 'a person reads only their own progress');
select ok((select count(*) from public.challenges) >= 8, 'and every challenge');

select pg_temp.login(18);
select is((select string_agg(right(cafe_id::text, 1), ',' order by cafe_id) from public.my_challenge_cafes('Testpur')
            where challenge_id = pg_temp.ch(1)), '1,2,3,4', 'with no steps yet every live café counts');
select pg_temp.login(7);
select is((select string_agg(right(cafe_id::text, 1), ',' order by cafe_id) from public.my_challenge_cafes('Testpur')
            where challenge_id = pg_temp.ch(1)), '3,4', 'but never the cafés of a brand the person works for');
reset role;
select pg_temp.only(3);
select pg_temp.login(18);
select is((select string_agg(right(cafe_id::text, 1), ',' order by cafe_id) from public.my_challenge_cafes('Testpur')),
  '1,4', 'early: cafés that open before the time on some day');
select is(public.challenge_detail(pg_temp.ch(1)), null, 'taken off: null for someone who did not complete it');
select pg_temp.login(16);
select is(public.challenge_detail(pg_temp.ch(1)) ->> 'xp_paid', '150', 'and still there for someone who did');
select is((select jsonb_agg(c ->> 'title') from jsonb_array_elements(public.my_challenges('Testpur') -> 'challenges') c),
  '["Challenge 3", "Challenge 1"]'::jsonb, 'in the list as well');

-- Who may write --------------------------------------------------------------------------------------
select throws_ok($$ insert into public.challenges (season_id, kind, params, title, short_title, xp, starts_at, ends_at)
  select season_id, kind, params, 'Mine', 'Mine', 1000, starts_at, ends_at from public.challenges limit 1 $$, '42501', null, 'no direct challenge');
select throws_ok($$ update public.challenges set xp = 1000 $$, '42501', null, 'no change to one');
select throws_ok(format($$ insert into public.challenge_progress (user_id, challenge_id, done) values (%L, %L, 1) $$,
  pg_temp.uid(16), pg_temp.ch(3)), '42501', null, 'no direct progress');
select throws_ok($$ update public.challenge_progress set done = 3 $$, '42501', null, 'no change to it');
select throws_ok($$ delete from public.challenge_progress $$, '42501', null, 'and no delete');
select throws_ok(format($$ select public.set_challenge_active(%L, true) $$, pg_temp.ch(1)), '42501', null, 'a customer cannot turn one on');
select pg_temp.login(30);
select lives_ok(format($$ select public.set_challenge_active(%L, true) $$, pg_temp.ch(1)), 'an admin can');
select throws_ok(format($$ select public.set_challenge_active(%L, true) $$, pg_temp.ch(99)), 'P0002', null, 'not one that does not exist');
select is((select active from public.challenges where id = pg_temp.ch(1)), true, 'and it is on');
select is((select count(*) from public.challenge_progress), 0::bigint, 'an admin does not read other people''s progress');
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$ select public.my_challenges('Testpur') $$, '42501', 'sign in first', 'the list needs a person');
select throws_ok(format($$ select public.challenge_detail(%L) $$, pg_temp.ch(1)), '42501', 'sign in first', 'one challenge too');
select throws_ok($$ select * from public.my_challenge_cafes('Testpur') $$, '42501', 'sign in first', 'and the map');
reset role;
select ok(not has_function_privilege('anon', f, 'execute'), 'signed out: no ' || f)
  from unnest(array['public.my_challenges(text)', 'public.challenge_detail(uuid)', 'public.my_challenge_cafes(text)',
    'public.set_challenge_active(uuid, boolean)',
    'public.create_challenge(text, text, jsonb, text, text, integer, timestamptz, timestamptz)']) f;
select ok(not has_table_privilege('anon', t, 'select'), 'signed out: does not read ' || t)
  from unnest(array['public.challenges', 'public.challenge_progress']) t;
select ok(not has_function_privilege('authenticated', f, 'execute'), 'no client calls ' || f)
  from unnest(array['private.update_challenges(uuid, text, timestamptz, boolean)',
    'private.challenge_steps(public.challenges, uuid)', 'private.challenge_cafes_left(public.challenges, uuid)',
    'private.challenge_card(public.challenges, uuid)']) f;

select * from finish();
rollback;
