-- Communities, roles, members and events: what the tables refuse, and what a signed-out person,
-- a signed-in person and an admin can read and write.
begin;
create extension if not exists pgtap with schema extensions;
select plan(71);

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

-- Fixtures (as postgres) ------------------------------------------------------
-- 1 a customer, 2 a member who shows their name, 3 a member who hides it, 4 to 6 organisers
-- (4 a member who was never asked),
-- 7 one too many, 8 an admin.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230011100' || lpad(n::text, 2, '0') from generate_series(1, 8) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Person ' || right(id::text, 1) where id::text like '11000000-%';
update public.users set show_name = true, show_name_asked = true where id = pg_temp.uid(2);
update public.users set show_name = false, show_name_asked = true where id = pg_temp.uid(3);
insert into public.admins (user_id) values (pg_temp.uid(8));

insert into public.brands (id, name, card_slots, reward_text) values
  ('b1100000-0000-4000-8000-000000000001', 'Test Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, status) values
  ('c1100000-0000-4000-8000-000000000001', 'b1100000-0000-4000-8000-000000000001', 'Test Café',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live');

insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a1100000-0000-4000-8000-000000000001', 'Test Readers', 'test-readers', 'Book circle', 'Books',
   'Gulberg III', 'Every Thursday'),
  ('a1100000-0000-4000-8000-000000000002', 'Test Runners', 'test-runners', 'Run crew', 'Running',
   'Gulberg III', 'Every Sunday');

insert into public.community_roles (community_id, user_id, role, display_name) values
  ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(4), 'organiser', 'Organiser Four'),
  ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(5), 'co-host', 'Organiser Five');

insert into public.community_members (community_id, user_id) values
  ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(2)),
  ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(3)),
  ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(4));

insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select ('e1100000-0000-4000-8000-00000000000' || n)::uuid, 'a1100000-0000-4000-8000-000000000001',
       'c1100000-0000-4000-8000-000000000001', 'Test evening', now() + interval '2 days',
       now() + interval '2 days 2 hours', 10, s
  from unnest(enum_range(null::public.event_status)) with ordinality as t(s, n);

insert into public.event_rsvps (event_id, user_id, status) values
  ('e1100000-0000-4000-8000-000000000002', pg_temp.uid(2), 'going'),
  ('e1100000-0000-4000-8000-000000000002', pg_temp.uid(3), 'cancelled');

-- Constraints -----------------------------------------------------------------
create function pg_temp.set_community(col text, val text) returns text language sql as $$
  select format('update public.communities set %I = %s where slug = %L', col, val, 'test-readers')
$$;
create function pg_temp.set_event(col text, val text) returns text language sql as $$
  select format('update public.events set %I = %s where id = %L', col, val,
    'e1100000-0000-4000-8000-000000000002')
$$;

select lives_ok(pg_temp.set_community('about', 'repeat(''a'', 400)'), 'About takes 400 characters');
select throws_ok(pg_temp.set_community('about', 'repeat(''a'', 401)'), '23514', null, 'About refuses 401');
select lives_ok(pg_temp.set_community('photos', 'array_fill(''p.jpg''::text, array[6])'), 'six photos are fine');
select throws_ok(pg_temp.set_community('photos', 'array_fill(''p.jpg''::text, array[7])'), '23514', null,
  'a seventh photo is refused');
select throws_ok(pg_temp.set_community('slug', '''test-runners'''), '23505', null, 'a slug is unique');
select throws_ok(pg_temp.set_community('slug', '''Test Readers'''), '23514', null,
  'a slug is lower case letters, digits and single hyphens');
select lives_ok(pg_temp.set_community('whatsapp', '''https://chat.whatsapp.com/AbCdEf0123456789'''),
  'a WhatsApp group link is taken');
select throws_ok(pg_temp.set_community('whatsapp', '''https://example.com/group'''), '23514', null,
  'any other link is refused');

select lives_ok(pg_temp.set_event('capacity', '4'), 'capacity 4 is the least');
select lives_ok(pg_temp.set_event('capacity', '60'), 'capacity 60 is the most');
select throws_ok(pg_temp.set_event('capacity', '3'), '23514', null, 'capacity 3 is refused');
select throws_ok(pg_temp.set_event('capacity', '61'), '23514', null, 'capacity 61 is refused');
select throws_ok(pg_temp.set_event('capacity', 'null'), '23502', null, 'capacity is required');
select throws_ok(pg_temp.set_event('cafe_id', 'null'), '23502', null, 'an event needs a café');
select throws_ok(pg_temp.set_event('ends_at', 'starts_at'), '23514', null, 'an event ends after it starts');

select lives_ok($$ insert into public.community_roles (community_id, user_id, role, display_name)
  values ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(6), 'co-host', 'Organiser Six') $$,
  'a third organiser or co-host is fine');
select throws_ok($$ insert into public.community_roles (community_id, user_id, role, display_name)
  values ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(7), 'co-host', 'Organiser Seven') $$,
  '23514', null, 'a fourth is refused');
select throws_ok($$ insert into public.community_roles (community_id, user_id, display_name)
  select 'a1100000-0000-4000-8000-000000000002', pg_temp.uid(n), 'Organiser' from generate_series(4, 7) n $$,
  '23514', null, 'four in one statement are refused too');
select lives_ok($$ update public.community_roles set role = 'organiser' where user_id = pg_temp.uid(6) $$,
  'a role can change while there are three');

-- Signed out --------------------------------------------------------------------
select pg_temp.login_anon();
select throws_ok(format('select * from public.%I', t), '42501', null, 'signed out: cannot read ' || t)
  from unnest(array['communities', 'community_roles', 'community_members', 'events', 'event_rsvps']) t;
select ok(not has_function_privilege('anon', f, 'execute'), 'signed out: cannot call ' || f)
  from unnest(array['public.member_count(public.communities)', 'public.going_count(public.events)',
    'public.places_left(public.events)', 'public.rsvp_going(uuid)', 'public.rsvp_cancel(uuid)',
    'public.event_shown_going(uuid)', 'public.community_shown_members(uuid)']) f;
reset role;

-- A signed-in person --------------------------------------------------------------
select pg_temp.login(1);
select is((select count(*)::int from public.communities where slug like 'test-%'), 2,
  'person: reads communities');
select is((select count(*)::int from public.community_roles
            where community_id = 'a1100000-0000-4000-8000-000000000001'), 3, 'person: reads who runs one');
select set_eq($$ select status::text from public.events where id::text like 'e1100000-%' $$,
  array['confirmed', 'cancelled', 'done'], 'person: reads events the café has said yes to');
select is((select count(*)::int from public.community_members), 0, 'person: reads no one else''s membership');
select results_eq($$ select * from public.community_shown_members('a1100000-0000-4000-8000-000000000001') $$,
  $$ values (pg_temp.uid(2), 'Person 2'::text) $$,
  'person: gets the name of the member who shows it, not of one who hides it or was never asked');
select is((select c.member_count from public.communities c where c.slug = 'test-readers'), 3,
  'person: reads the number of members, hidden ones included');
select results_eq($$ select e.going_count, e.places_left from public.events e
    where e.id = 'e1100000-0000-4000-8000-000000000002' $$,
  $$ values (1, 59) $$, 'person: reads the number going and the places left');
select is((select count(*)::int from public.event_rsvps), 0, 'person: sees nobody else''s RSVP');

select throws_ok($$ insert into public.communities (name, slug, kind, tag, area, often)
  values ('Mine', 'mine', 'Book circle', 'Books', 'Gulberg III', 'Every day') $$,
  '42501', null, 'person: cannot create a community');
select is(pg_temp.rows_changed($$ update public.communities set about = 'x' $$), 0,
  'person: cannot edit a community');
select is(pg_temp.rows_changed($$ delete from public.communities $$), 0, 'person: cannot delete a community');
select throws_ok($$ insert into public.community_roles (community_id, user_id, display_name)
  values ('a1100000-0000-4000-8000-000000000002', pg_temp.uid(1), 'Me') $$,
  '42501', null, 'person: cannot make themselves an organiser');
select throws_ok($$ insert into public.events (community_id, cafe_id, title, starts_at, ends_at, capacity)
  values ('a1100000-0000-4000-8000-000000000001', 'c1100000-0000-4000-8000-000000000001', 'Mine',
    now() + interval '1 day', now() + interval '2 days', 10) $$,
  '42501', null, 'person: cannot create an event');
select is(pg_temp.rows_changed($$ update public.events set capacity = 60 $$), 0,
  'person: cannot edit an event');
select throws_ok($$ insert into public.event_rsvps (event_id, user_id, status)
  values ('e1100000-0000-4000-8000-000000000002', pg_temp.uid(1), 'going') $$,
  '42501', null, 'person: cannot write an RSVP directly');
select throws_ok($$ update public.event_rsvps set status = 'going' $$, '42501', null,
  'person: cannot change an RSVP directly');
select throws_ok($$ delete from public.event_rsvps $$, '42501', null,
  'person: cannot delete an RSVP directly');

select throws_ok($$ insert into public.community_members (community_id, user_id)
  values ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(7)) $$,
  '42501', null, 'person: cannot join for someone else');
select lives_ok($$ insert into public.community_members (community_id, user_id)
  values ('a1100000-0000-4000-8000-000000000001', pg_temp.uid(1)) $$, 'person: joins');
select is((select count(*)::int from public.community_members), 1, 'person: reads their own membership only');
select throws_ok($$ update public.community_members set community_id = 'a1100000-0000-4000-8000-000000000002' $$,
  '42501', null, 'person: cannot move a membership');
select is(pg_temp.rows_changed($$ delete from public.community_members where user_id = pg_temp.uid(2) $$), 0,
  'person: cannot remove another member');
select is(pg_temp.rows_changed($$ delete from public.community_members where user_id = pg_temp.uid(1) $$), 1,
  'person: leaves');
reset role;

select pg_temp.login(4);
select is(pg_temp.rows_changed($$ delete from public.community_members where user_id = pg_temp.uid(4) $$), 0,
  'organiser: cannot leave their own community');
select is(pg_temp.rows_changed($$ update public.communities set about = 'x' $$), 0,
  'organiser: cannot edit the page yet');
reset role;

-- One answer per person ----------------------------------------------------------------
select pg_temp.login(4);
select results_eq($$ select show_name, show_name_asked from public.users $$, $$ values (false, false) $$,
  'answer: not asked at first');
select lives_ok($$ update public.users set display_name = 'Person 4', show_name = false $$,
  'answer: the profile screen saves a name');
select is((select show_name_asked from public.users), false, 'answer: which is not an answer');
select lives_ok($$ update public.users set show_name = false, show_name_asked = true $$, 'answer: hidden');
select results_eq($$ select show_name, show_name_asked from public.users $$, $$ values (false, true) $$,
  'answer: hidden is told apart from not asked');
select lives_ok($$ update public.users set show_name_asked = false $$, 'answer: trying to be asked again');
select is((select show_name_asked from public.users), true, 'answer: once asked, stays asked');
reset role;
select pg_temp.login(5);
select lives_ok($$ update public.users set show_name = true $$, 'answer: the profile switch turned on');
select is((select show_name_asked from public.users), true, 'answer: counts as asked');
select is(pg_temp.rows_changed($$ update public.users set show_name = true, show_name_asked = true
  where id = pg_temp.uid(3) $$), 0, 'answer: nobody can answer for someone else');
reset role;

-- An admin --------------------------------------------------------------------------
select pg_temp.login(8);
select lives_ok($$ insert into public.communities (name, slug, kind, tag, area, often)
  values ('Test Games', 'test-games', 'Game night', 'Games', 'Gulberg III', 'Every Friday') $$,
  'admin: creates a community');
select lives_ok($$ insert into public.events (community_id, cafe_id, title, starts_at, ends_at, capacity, status)
  values ('a1100000-0000-4000-8000-000000000001', 'c1100000-0000-4000-8000-000000000001', 'By the team',
    now() + interval '1 day', now() + interval '2 days', 10, 'confirmed') $$, 'admin: creates an event');
select throws_ok($$ update public.event_rsvps set status = 'going' $$, '42501', null,
  'admin: cannot write RSVPs directly either');
reset role;

-- Deleting an account -----------------------------------------------------------------
insert into public.community_roles (community_id, user_id, display_name) values
  ('a1100000-0000-4000-8000-000000000002', pg_temp.uid(2), 'Organiser Two');
select lives_ok($$ delete from auth.users where id = pg_temp.uid(2) $$, 'an account can be deleted');
select is((select count(*)::int from public.community_members where user_id = pg_temp.uid(2))
    + (select count(*)::int from public.community_roles where user_id = pg_temp.uid(2))
    + (select count(*)::int from public.event_rsvps where user_id = pg_temp.uid(2)), 0,
  'its memberships, roles and RSVPs go with it');

select * from finish();
rollback;
