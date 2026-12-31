-- The perk at the counter (17.1): an owner's shift accepts an event and sets its perk in one call. A
-- barista's shift, a shift that has ended, another café and a perk nobody knows are refused, and
-- nothing is saved. A repeating event is answered, and gets its perk, once for the run.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Helpers -------------------------------------------------------------------
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('42000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n int) returns uuid language sql immutable as $$
  select ('c4200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n int) returns uuid language sql immutable as $$
  select ('5a420000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.com(n int) returns uuid language sql immutable as $$
  select ('a4200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

-- Day d from today at hour h, in Lahore.
create function pg_temp.t(d int, h int) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') + d * interval '1 day' + h * interval '1 hour')
    at time zone 'Asia/Karachi'
$$;
-- How a call is refused: SQLSTATE and the reason in DETAIL. 'ok' when it is not.
create function pg_temp.refusal(sql text) returns text language plpgsql as $$
declare s text; d text;
begin
  execute sql;
  return 'ok';
exception when others then
  get stacked diagnostics s = returned_sqlstate, d = pg_exception_detail;
  return s || ' ' || d;
end $$;
create function pg_temp.ev(p_title text, n int default 1) returns uuid language sql security definer as $$
  select e.id from public.events e where e.title = p_title order by e.starts_at, e.created_at, e.id offset n - 1 limit 1
$$;
create function pg_temp.propose(p_title text, d int, h int, p_cafe int default 1, p_com int default 1,
  p_capacity int default 4, p_audience text default 'open', p_repeat text default 'none') returns jsonb language sql as $$
  select public.propose_event(pg_temp.com(p_com), pg_temp.cafe(p_cafe), p_title, pg_temp.t(d, h), pg_temp.t(d, h + 2),
    p_capacity, 'A quiet evening', p_audience, p_repeat, 'We sit upstairs')
$$;
-- Fixtures (as postgres) ------------------------------------------------------
-- 1 runs community 1, 10 owns café 1,
-- 11 is a barista there and 12 owns café 2.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230042000' || lpad(n::text, 2, '0') from generate_series(1, 15) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Person ' || right(id::text, 2)::int where id::text like '42000000-%';

insert into public.brands (id, name, card_slots, reward_text) values
  ('b4200000-0000-4000-8000-000000000001', 'Test Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, status, hours)
select true, pg_temp.cafe(n), 'b4200000-0000-4000-8000-000000000001', 'Test Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', s::public.cafe_status, h::jsonb
  from (values (1, 'live', '{}'), (3, 'draft', '{}'),
    (2, 'live', '{"mon": [["09:00", "23:00"]], "tue": [["09:00", "23:00"]], "wed": [["09:00", "23:00"]],
      "thu": [["09:00", "23:00"]], "fri": [["09:00", "23:00"]], "sat": [["09:00", "23:00"]],
      "sun": [["09:00", "23:00"]]}')) t(n, s, h);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.staff(1), pg_temp.cafe(1), 'Owner One', 'owner', pg_temp.uid(10)),
  (pg_temp.staff(2), pg_temp.cafe(1), 'Barista One', 'barista', pg_temp.uid(11)),
  (pg_temp.staff(3), pg_temp.cafe(2), 'Owner Two', 'owner', pg_temp.uid(12));
insert into public.counter_devices (id, cafe_id)
select ('e7420000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(c) from (values (1, 1), (2, 1), (3, 2)) t(n, c);
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-42-' || n), ('e7420000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(c),
       pg_temp.staff(n), now(), now() + interval '12 hours'
  from (values (1, 1), (2, 1), (3, 2)) t(n, c);

insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.com(1), 'Life Readers', 'life-readers', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.com(2), 'Life Runners', 'life-runners', 'Run crew', 'Running', 'Gulberg III', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.com(1), pg_temp.uid(1), 'organiser', 'Organiser One'),
  (pg_temp.com(1), pg_temp.uid(2), 'co-host', 'Host Two'),
  (pg_temp.com(2), pg_temp.uid(3), 'organiser', 'Organiser Three');

-- What the database holds for the nth event of a title, whoever is signed in.
create function pg_temp.perk(p_title text, n int default 1) returns text language sql security definer as $$
  select p.perk from private.event_perks p where p.event_id = pg_temp.ev(p_title, n) and p.cafe_id = pg_temp.cafe(1)
$$;
create function pg_temp.state(p_title text, n int default 1) returns text language sql security definer as $$
  select e.status::text from public.events e where e.id = pg_temp.ev(p_title, n)
$$;
create function pg_temp.accept(p_token text, p_title text, p_perk text) returns jsonb language sql as $$
  select public.counter_answer_event(p_token, pg_temp.ev(p_title), true, p_perk => p_perk)
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
-- A fourth shift, the owner's own, which has ended.
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-42-4'), 'e7420000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1),
       now() - interval '13 hours', now() - interval '1 hour';

select has_function('public', 'counter_answer_event', array['text', 'uuid', 'boolean', 'text', 'text'], 'one function answers');
select is((select count(*)::int from pg_catalog.pg_proc where proname = 'counter_answer_event'), 1, 'and there is no second one');

select pg_temp.login(1);
select pg_temp.propose('One', 3, 18);
select pg_temp.propose('Plain', 4, 18);
select pg_temp.propose('Older app', 5, 18);
select pg_temp.propose('Declined', 6, 18);
select pg_temp.propose('Weekly', 9, 18, p_repeat => 'weekly');

-- Refused, and nothing saved ------------------------------------------------------
select pg_temp.login_anon();
select is(pg_temp.refusal($$ select pg_temp.accept('tok-42-2', 'One', 'double_punch') $$), '42501 not_owner',
  'a barista''s shift cannot accept with a perk');
select is(pg_temp.refusal($$ select pg_temp.accept('tok-42-3', 'One', 'double_punch') $$), 'P0002 not_found',
  'nor an owner at another café');
select throws_ok($$ select pg_temp.accept('tok-42-4', 'One', 'double_punch') $$, 'CF003', null, 'nor a shift that has ended');
select throws_ok($$ select pg_temp.accept('nonsense', 'One', 'double_punch') $$, 'CF003', null, 'nor no shift at all');
select is(pg_temp.refusal($$ select pg_temp.accept('tok-42-1', 'One', 'free_cake') $$), '22023 perk', 'an unknown perk is refused');
select is(pg_temp.state('One'), 'requested', 'the event still waits');
select is(pg_temp.perk('One'), null, 'and has no perk');

-- An owner's shift ------------------------------------------------------------------
select is(pg_temp.accept('tok-42-1', 'One', 'double_punch'), '{"already": null, "state": "confirmed"}'::jsonb,
  'an owner accepts with a double punch');
select is(pg_temp.perk('One'), 'double_punch', 'and the perk is saved with the answer');
select is(pg_temp.accept('tok-42-1', 'One', 'none') -> 'already' ->> 'by', 'Owner One', 'a second answer hears who gave the first');
select is(pg_temp.perk('One'), 'double_punch', 'and changes no perk');
select pg_temp.accept('tok-42-1', 'Plain', 'none');
select is(pg_temp.state('Plain') || ' ' || pg_temp.perk('Plain'), 'confirmed none', 'an owner accepts without a perk');
select public.counter_answer_event('tok-42-1', pg_temp.ev('Older app'), true);
select is(pg_temp.state('Older app'), 'confirmed', 'an app that sends no perk still accepts');
select is(pg_temp.perk('Older app'), null, 'and sets none');
select public.counter_answer_event('tok-42-1', pg_temp.ev('Declined'), false, 'We are full', 'double_punch');
select is(pg_temp.state('Declined'), 'declined', 'an owner declines');
select is(pg_temp.perk('Declined'), null, 'and a declined event gets no perk');
select pg_temp.accept('tok-42-1', 'Weekly', 'double_punch');
select is((select array_agg(pg_temp.state('Weekly', n) || ' ' || pg_temp.perk('Weekly', n)) from generate_series(1, 4) n),
  array_fill('confirmed double_punch'::text, array[4]), 'one answer accepts the run and sets the perk on each');

-- The owner's own phone reads what the counter set, and a moved event takes the new answer's perk --------
select pg_temp.login(10);
select is(public.owner_event_perk(pg_temp.ev('One')), 'double_punch', 'the owner''s phone reads the same perk');
select pg_temp.login(1);
select public.change_event(pg_temp.ev('One'), p_starts_at => pg_temp.t(3, 15), p_ends_at => pg_temp.t(3, 17));
select is(pg_temp.perk('One'), 'double_punch', 'asking for another time leaves the perk');
select pg_temp.login_anon();
select pg_temp.accept('tok-42-1', 'One', 'none');
select is(pg_temp.perk('One'), 'none', 'the answer to the new time sets it again');
select is(pg_temp.perk('Weekly', 2), 'double_punch', 'and leaves other events alone');

select * from finish();
rollback;
