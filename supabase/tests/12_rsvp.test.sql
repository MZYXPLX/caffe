-- Going and Cancel: rsvp_going and rsvp_cancel, with the counts they return.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Helpers -------------------------------------------------------------------
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('11000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

create function pg_temp.login(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

-- Rows changed by a statement, run as the current role.
create function pg_temp.rows_changed(sql text) returns int language plpgsql as $$
declare n int;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- What a call returned, as {status, going, places_left}.
create function pg_temp.answer(p_status text, p_going int, p_left int) returns jsonb language sql as $$
  select jsonb_build_object('status', p_status, 'going', p_going, 'places_left', p_left)
$$;
create function pg_temp.event(n int) returns uuid language sql immutable as $$
  select ('e1200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230011200' || lpad(n::text, 2, '0') from generate_series(1, 6) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;

update public.users set display_name = 'Person ' || right(id::text, 1) where id::text like '11000000-%';

insert into public.brands (id, name, card_slots, reward_text) values
  ('b1200000-0000-4000-8000-000000000001', 'Test Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, status) values
  ('c1200000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', 'Test Café',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a1200000-0000-4000-8000-000000000001', 'Test Readers', 'test-readers', 'Book circle', 'Books',
   'Gulberg III', 'Every Thursday');

-- 1 confirmed with 4 places, 2 cancelled, 3 only requested, 4 already on.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.event(n), 'a1200000-0000-4000-8000-000000000001', 'c1200000-0000-4000-8000-000000000001',
       'Test evening', now() + s, now() + s + interval '2 hours', 4, st::public.event_status
  from (values (1, interval '2 days', 'confirmed'), (2, interval '2 days', 'cancelled'),
               (3, interval '2 days', 'requested'), (4, interval '-1 minute', 'confirmed')) t(n, s, st);
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.event(2), pg_temp.uid(1), 'going'), (pg_temp.event(4), pg_temp.uid(1), 'going');

-- Who may call ------------------------------------------------------------------
select pg_temp.login_anon();
select throws_ok($$ select public.rsvp_going(pg_temp.event(1)) $$, '42501', null, 'signed out: no Going');
select throws_ok($$ select public.rsvp_cancel(pg_temp.event(1)) $$, '42501', null, 'signed out: no Cancel');
reset role;

-- The happy path, twice each -------------------------------------------------------
select pg_temp.login(1);
select throws_ok($$ select public.rsvp_cancel(pg_temp.event(1)) $$, 'CF014', null,
  'Cancel without ever going is refused');
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 1, 3), 'Going takes a place');
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 1, 3),
  'Going twice gives the same result');
select results_eq($$ select status::text from public.event_rsvps where event_id = pg_temp.event(1) $$,
  array['going'], 'they read their own RSVP');
select is(public.rsvp_cancel(pg_temp.event(1)), pg_temp.answer('cancelled', 0, 4), 'Cancel frees the place');
select is(public.rsvp_cancel(pg_temp.event(1)), pg_temp.answer('cancelled', 0, 4),
  'Cancel twice gives the same result');
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 1, 3), 'Going again after a cancel');
reset role;

-- Full ----------------------------------------------------------------------------
select pg_temp.login(2);
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 2, 2), 'the second person');
select is((select count(*)::int from public.event_rsvps), 1, 'they see only their own RSVP');
select pg_temp.login(3);
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 3, 1), 'the third person');
select pg_temp.login(4);
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 4, 0), 'the last place');
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 4, 0),
  'someone with a place at a full event keeps it on a second tap');
select pg_temp.login(5);
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('waitlist', 4, 0) || '{"position": 1}',
  'a full event puts them on the waitlist');
select results_eq($$ select e.going_count, e.places_left from public.events e where e.id = pg_temp.event(1) $$,
  $$ values (4, 0) $$, 'which changed no count');

-- A freed place goes to the first on the waitlist ------------------------------------------
select pg_temp.login(2);
select is(public.rsvp_cancel(pg_temp.event(1)), pg_temp.answer('cancelled', 4, 0), 'one person cancels');
select pg_temp.login(5);
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 4, 0), 'the person waiting has the place');
select pg_temp.login(2);
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('waitlist', 4, 0) || '{"position": 1}',
  'and the one who cancelled has no claim on it');
select is(public.rsvp_cancel(pg_temp.event(1)), pg_temp.answer('cancelled', 4, 0), 'they leave the waitlist');

-- Not open, started, unknown --------------------------------------------------------------
select pg_temp.login(6);
select throws_ok($$ select public.rsvp_going(pg_temp.event(2)) $$, 'CF011', null, 'no Going on a cancelled event');
select throws_ok($$ select public.rsvp_going(pg_temp.event(3)) $$, 'CF011', null,
  'no Going before the café has said yes');
select throws_ok($$ select public.rsvp_going(pg_temp.event(4)) $$, 'CF012', null, 'no Going after the start');
select throws_ok($$ select public.rsvp_going(pg_temp.event(9)) $$, 'P0002', null, 'no such event');
select pg_temp.login(1);
select throws_ok($$ select public.rsvp_cancel(pg_temp.event(4)) $$, 'CF012', null, 'no Cancel after the start');
select is(public.rsvp_cancel(pg_temp.event(2)), pg_temp.answer('cancelled', 0, 4),
  'a place at a cancelled event can still be given up before its start');
reset role;

-- Who shows as going --------------------------------------------------------------------------
-- 3, 4, 1 and 5 hold the four places of event 1, and nobody has been asked about their name.
-- A second event and two communities with 3 in them.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  (pg_temp.event(5), 'a1200000-0000-4000-8000-000000000001', 'c1200000-0000-4000-8000-000000000001',
   'Second evening', now() + interval '3 days', now() + interval '3 days 2 hours', 4, 'confirmed');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a1200000-0000-4000-8000-000000000002', 'Test Runners', 'test-runners', 'Run crew', 'Running',
   'Gulberg III', 'Every Sunday');
insert into public.community_members (community_id, user_id) values
  ('a1200000-0000-4000-8000-000000000001', pg_temp.uid(3)),
  ('a1200000-0000-4000-8000-000000000002', pg_temp.uid(3));

-- Every list person 3 could be on: two events and two communities.
create function pg_temp.lists_with(n int) returns int language sql as $$
  select count(*)::int from (
    select user_id from public.event_shown_going(pg_temp.event(1))
    union all select user_id from public.event_shown_going(pg_temp.event(5))
    union all select user_id from public.community_shown_members('a1200000-0000-4000-8000-000000000001')
    union all select user_id from public.community_shown_members('a1200000-0000-4000-8000-000000000002')
  ) l where user_id = pg_temp.uid(n)
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.login(5);
select lives_ok($$ update public.users set show_name = true, show_name_asked = true $$, 'person 5 shows their name');
select pg_temp.login(3);
select is(public.rsvp_going(pg_temp.event(5)), pg_temp.answer('going', 1, 3), 'going without being a member');
select pg_temp.login(6);
select is(pg_temp.lists_with(3), 0, 'not asked counts as hidden on every list');
select pg_temp.login(3);
select lives_ok($$ update public.users set show_name = true, show_name_asked = true $$, 'person 3 shows their name');
select pg_temp.login(6);
select is(pg_temp.lists_with(3), 4, 'they appear in every community and event at once');
select results_eq($$ select * from public.event_shown_going(pg_temp.event(1)) $$,
  $$ values (pg_temp.uid(3), 'Person 3'::text), (pg_temp.uid(5), 'Person 5'::text) $$,
  'the names come in the order they joined, and the two hidden people are left out');
select is((select e.going_count from public.events e where e.id = pg_temp.event(1)), 4,
  'the hidden people are still in the number');
select ok(not exists (select 1 from public.event_shown_going(pg_temp.event(1)) g where g::text like '%92300%')
    and not exists (select 1 from public.community_shown_members('a1200000-0000-4000-8000-000000000001') m
                     where m::text like '%92300%'), 'no list holds a phone number');
select is((select count(*)::int from public.event_rsvps), 0, 'the RSVP rows themselves stay closed');
select pg_temp.login(3);
select lives_ok($$ update public.users set show_name = false $$, 'person 3 hides their name again');
select pg_temp.login(6);
select is(pg_temp.lists_with(3), 0, 'they disappear from every community and event at once');
select pg_temp.login(5);
select is(public.rsvp_cancel(pg_temp.event(1)), pg_temp.answer('cancelled', 3, 1), 'person 5 cancels');
select is((select count(*)::int from public.event_shown_going(pg_temp.event(1))), 0,
  'someone who cancelled is off the list');
select is(public.rsvp_going(pg_temp.event(1)), pg_temp.answer('going', 4, 0), 'and goes again');
reset role;

-- Deleting an account frees its place ------------------------------------------------------
delete from auth.users where id = pg_temp.uid(5);
select is((select e.places_left from public.events e where e.id = pg_temp.event(1)), 1,
  'a deleted account frees its place');

select * from finish();
rollback;
