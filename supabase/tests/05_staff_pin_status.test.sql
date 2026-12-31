-- M2c staff_pin_status(): only admins and server code can see which staff at a café have a PIN,
-- it lists only that café's staff, and it never returns a hash.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- customer 6101, owner of café 1 6102, admin 6103.
insert into auth.users (id, phone) values
  ('61010000-0000-4000-8000-000000000001', '923006100001'),
  ('61010000-0000-4000-8000-000000000002', '923006100002'),
  ('61010000-0000-4000-8000-000000000003', '923006100003');

insert into public.admins (user_id) values ('61010000-0000-4000-8000-000000000003');

insert into public.brands (id, name, card_slots, reward_text) values
  ('b6100000-0000-4000-8000-000000000001', 'Pin Brand', 8, '8 punches = 1 free drink');

insert into public.cafes (has_card, id, brand_id, name, location, area, status) values
  (true, 'c6100000-0000-4000-8000-000000000001', 'b6100000-0000-4000-8000-000000000001', 'Pin Café One',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live'),
  (true, 'c6100000-0000-4000-8000-000000000002', 'b6100000-0000-4000-8000-000000000001', 'Pin Café Two',
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', 'live');

-- Café one: owner (PIN), Bilal (PIN), Sana (no PIN). Café two: Zoya (PIN).
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  ('f6100000-0000-4000-8000-000000000001', 'c6100000-0000-4000-8000-000000000001',
   '61010000-0000-4000-8000-000000000002', 'Hina', 'owner'),
  ('f6100000-0000-4000-8000-000000000002', 'c6100000-0000-4000-8000-000000000001', null, 'Bilal', 'barista'),
  ('f6100000-0000-4000-8000-000000000003', 'c6100000-0000-4000-8000-000000000001', null, 'Sana', 'barista'),
  ('f6100000-0000-4000-8000-000000000004', 'c6100000-0000-4000-8000-000000000002', null, 'Zoya', 'barista');

insert into private.staff_pins (cafe_staff_id, pin_hash, updated_at) values
  ('f6100000-0000-4000-8000-000000000001', extensions.crypt('5555', extensions.gen_salt('bf')), now() - interval '2 days'),
  ('f6100000-0000-4000-8000-000000000002', extensions.crypt('1111', extensions.gen_salt('bf')), now() - interval '2 days'),
  ('f6100000-0000-4000-8000-000000000004', extensions.crypt('4444', extensions.gen_salt('bf')), now() - interval '2 days');

-- Shape ------------------------------------------------------------------------
select function_returns('public', 'staff_pin_status', array['uuid'], 'setof record',
  'staff_pin_status(uuid) returns a set of rows');
select is(
  (select array_agg(a order by a) from unnest((select proargnames from pg_proc
     where proname = 'staff_pin_status' and pronamespace = 'public'::regnamespace)) a),
  array['cafe_staff_id', 'p_cafe_id', 'pin_set_at'],
  'staff_pin_status returns only the staff id and when the PIN was set, never a hash');

-- anon ----------------------------------------------------------------------
select pg_temp.login_anon();
select throws_ok($$ select * from public.staff_pin_status('c6100000-0000-4000-8000-000000000001') $$,
  '42501', null, 'anon: cannot call staff_pin_status');

-- customer --------------------------------------------------------------------
select pg_temp.login('61010000-0000-4000-8000-000000000001');
select throws_ok($$ select * from public.staff_pin_status('c6100000-0000-4000-8000-000000000001') $$,
  '42501', null, 'customer: cannot see which staff have a PIN');

-- owner -----------------------------------------------------------------------
select pg_temp.login('61010000-0000-4000-8000-000000000002');
select throws_ok($$ select * from public.staff_pin_status('c6100000-0000-4000-8000-000000000001') $$,
  '42501', null, 'owner: cannot see which staff have a PIN, even at their own café (D44)');

-- admin -----------------------------------------------------------------------
select pg_temp.login('61010000-0000-4000-8000-000000000003');
select results_eq(
  $$ select cafe_staff_id from public.staff_pin_status('c6100000-0000-4000-8000-000000000001')
     order by cafe_staff_id $$,
  $$ values ('f6100000-0000-4000-8000-000000000001'::uuid), ('f6100000-0000-4000-8000-000000000002'::uuid) $$,
  'admin: lists the staff at this café who have a PIN, and not those without');
select is(
  (select count(*)::int from public.staff_pin_status('c6100000-0000-4000-8000-000000000002')), 1,
  'admin: another café lists only its own staff');
select is(
  (select count(*)::int from public.staff_pin_status(gen_random_uuid())), 0,
  'admin: a café that does not exist lists nobody');
select lives_ok($$ select public.set_staff_pin('f6100000-0000-4000-8000-000000000003', '3333') $$,
  'admin: sets a PIN for Sana');
select is(
  (select count(*)::int from public.staff_pin_status('c6100000-0000-4000-8000-000000000001')), 3,
  'admin: Sana now shows as having a PIN');
select ok(
  (select pin_set_at > now() - interval '1 minute' from public.staff_pin_status('c6100000-0000-4000-8000-000000000001')
    where cafe_staff_id = 'f6100000-0000-4000-8000-000000000003'),
  'admin: pin_set_at is when the PIN was set');
select throws_ok($$ select * from private.staff_pins $$, '42501', null,
  'admin: still cannot read the PIN table itself');

-- server code (service role) ---------------------------------------------------
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
set local role service_role;
select is(
  (select count(*)::int from public.staff_pin_status('c6100000-0000-4000-8000-000000000002')), 1,
  'service role: can call staff_pin_status');
reset role;

select * from finish();
rollback;
