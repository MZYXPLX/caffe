-- Row-level security and grants: what anon, a customer, a barista, a removed staff member, a café
-- owner, an admin and the service role can and cannot do. Also that no client can read a device
-- secret or a staff PIN.
begin;
create extension if not exists pgtap with schema extensions;
select plan(111);

-- Helpers -------------------------------------------------------------------
-- Act as a signed-in user, as Supabase Auth would: role authenticated and a JWT with sub.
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
-- customer 1111, barista at the paused café 2222, staff removed from the draft café 3333,
-- admin 4444, owner of the live café 5555. Plus baristas with no app account (PIN only):
-- Bilal (current) and Old Hand (removed) at the live café, Zoya at the paused café.
insert into auth.users (id, phone) values
  ('11111111-1111-4111-8111-111111111111', '923001110001'),
  ('22222222-2222-4222-8222-222222222222', '923001110002'),
  ('33333333-3333-4333-8333-333333333333', '923001110003'),
  ('44444444-4444-4444-8444-444444444444', '923001110004'),
  ('55555555-5555-4555-8555-555555555555', '923001110005');

insert into public.admins (user_id) values ('44444444-4444-4444-8444-444444444444');

insert into public.brands (id, name, card_slots, reward_text) values
  ('b1000000-0000-4000-8000-000000000001', 'Live Brand', 8, '8 punches = 1 free drink'),
  ('b1000000-0000-4000-8000-000000000002', 'Hidden Brand', 6, '6 punches = 1 free drink');

insert into public.cafes (has_card, id, brand_id, name, location, area, status) values
  (true, 'c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'Live Café',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live'),
  (true, 'c1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002', 'Paused Café',
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', 'paused'),
  (true, 'c1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000002', 'Draft Café',
   extensions.st_point(74.36, 31.53, 4326)::extensions.geography, 'Model Town', 'draft');

insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, created_at, removed_at) values
  ('f1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000002',
   '22222222-2222-4222-8222-222222222222', 'Usman', 'barista', now(), null),
  ('f1000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000003',
   '33333333-3333-4333-8333-333333333333', 'Faisal', 'barista', now() - interval '2 days', now() - interval '1 day'),
  ('f1000000-0000-4000-8000-000000000005', 'c1000000-0000-4000-8000-000000000001',
   '55555555-5555-4555-8555-555555555555', 'Hina', 'owner', now(), null),
  ('f1000000-0000-4000-8000-000000000011', 'c1000000-0000-4000-8000-000000000001',
   null, 'Bilal', 'barista', now(), null),
  ('f1000000-0000-4000-8000-000000000012', 'c1000000-0000-4000-8000-000000000001',
   null, 'Old Hand', 'barista', now() - interval '2 days', now() - interval '1 day'),
  ('f1000000-0000-4000-8000-000000000013', 'c1000000-0000-4000-8000-000000000002',
   null, 'Zoya', 'barista', now(), null);

insert into private.staff_pins (cafe_staff_id, pin_hash) values
  ('f1000000-0000-4000-8000-000000000005', extensions.crypt('5555', extensions.gen_salt('bf'))),
  ('f1000000-0000-4000-8000-000000000011', extensions.crypt('1111', extensions.gen_salt('bf'))),
  ('f1000000-0000-4000-8000-000000000013', extensions.crypt('1313', extensions.gen_salt('bf')));

insert into public.devices (id, user_id, platform) values
  ('d1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'android'),
  ('d1000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'ios');

insert into private.device_secrets (device_id, totp_secret) values
  ('d1000000-0000-4000-8000-000000000001', extensions.gen_random_bytes(20)),
  ('d1000000-0000-4000-8000-000000000002', extensions.gen_random_bytes(20));

update public.users set display_name = 'Customer One' where id = '11111111-1111-4111-8111-111111111111';

-- RLS is on for every table --------------------------------------------------
select ok((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r'),
  'RLS is enabled on every table in public');
select ok((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'private' and c.relname in ('device_secrets', 'staff_pins')),
  'RLS is enabled on private.device_secrets and private.staff_pins');

-- =============================================================================
-- anon
-- =============================================================================
select pg_temp.login_anon();

select results_eq(
  $$ select id from public.cafes where id::text like 'c1000000-%' $$,
  $$ values ('c1000000-0000-4000-8000-000000000001'::uuid) $$,
  'anon: reads live cafés only, not paused or draft');
select results_eq(
  $$ select id from public.brands where id::text like 'b1000000-%' $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'anon: reads brands with a live café only');
select ok((select count(*) >= 3 from public.cafes where id::text like 'c0000000-%'),
  'anon: reads the seeded live cafés');
select throws_ok($$ select * from public.users $$, '42501', null, 'anon: cannot read users');
select throws_ok($$ select * from public.devices $$, '42501', null, 'anon: cannot read devices');
select throws_ok($$ select * from public.cafe_staff $$, '42501', null, 'anon: cannot read cafe_staff');
select throws_ok($$ select * from public.admins $$, '42501', null, 'anon: cannot read admins');
select throws_ok($$ select * from private.device_secrets $$, '42501', null, 'anon: cannot read device secrets');
select throws_ok($$ select * from private.staff_pins $$, '42501', null, 'anon: cannot read staff PINs');
select throws_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000011', '9999') $$,
  '42501', null, 'anon: cannot set a staff PIN');
select throws_ok($$ insert into public.brands (name, card_slots, reward_text) values ('X', 8, 'R') $$,
  '42501', null, 'anon: cannot insert brands');
select throws_ok($$ update public.cafes set name = 'X' $$, '42501', null, 'anon: cannot update cafés');
select throws_ok($$ delete from public.cafes $$, '42501', null, 'anon: cannot delete cafés');
select is(public.is_admin(), false, 'anon: is_admin() is false');
select is(public.is_staff_at('c1000000-0000-4000-8000-000000000002'), false, 'anon: is_staff_at() is false');
select is(public.is_owner_at('c1000000-0000-4000-8000-000000000001'), false, 'anon: is_owner_at() is false');

reset role;

-- =============================================================================
-- customer
-- =============================================================================
select pg_temp.login('11111111-1111-4111-8111-111111111111');

select results_eq($$ select id from public.users $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid) $$,
  'customer: reads only their own users row');
select is(pg_temp.rows_changed($$ update public.users set display_name = 'Ayesha', show_name = true,
            hidden_from_boards = true where id = '11111111-1111-4111-8111-111111111111' $$), 1,
  'customer: updates their own name and visibility settings');
select is(pg_temp.rows_changed($$ update public.users set display_name = 'Hacked'
            where id = '22222222-2222-4222-8222-222222222222' $$), 0,
  'customer: cannot update another user');
select throws_ok($$ update public.users set phone = '+923009999999'
  where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501', null, 'customer: cannot change their own phone');
select throws_ok($$ update public.users set created_at = now()
  where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501', null, 'customer: cannot change created_at');
select throws_ok($$ insert into public.users (id) values (gen_random_uuid()) $$,
  '42501', null, 'customer: cannot insert users rows');
select throws_ok($$ delete from public.users where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501', null, 'customer: cannot delete users rows');

select results_eq($$ select id from public.devices $$,
  $$ values ('d1000000-0000-4000-8000-000000000001'::uuid) $$,
  'customer: reads only their own devices');
select throws_ok($$ select * from private.device_secrets $$, '42501', null,
  'customer: cannot read device secrets');
select throws_ok($$ select totp_secret from private.device_secrets
  where device_id = 'd1000000-0000-4000-8000-000000000001' $$, '42501', null,
  'customer: cannot read the secret of their own device');
select throws_ok($$ insert into public.devices (user_id, platform)
  values ('11111111-1111-4111-8111-111111111111', 'android') $$,
  '42501', null, 'customer: cannot register a device directly (server functions only)');
select throws_ok($$ update public.devices set push_token = 'x' $$,
  '42501', null, 'customer: cannot update devices directly');

select results_eq($$ select id from public.cafes where id::text like 'c1000000-%' $$,
  $$ values ('c1000000-0000-4000-8000-000000000001'::uuid) $$,
  'customer: reads live cafés only');
select results_eq($$ select id from public.brands where id::text like 'b1000000-%' $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'customer: reads brands with a live café only');
select is((select count(*)::int from public.cafe_staff), 0, 'customer: sees no cafe_staff rows');
select is((select count(*)::int from public.admins), 0, 'customer: sees no admins');

select throws_ok($$ insert into public.brands (name, card_slots, reward_text) values ('X', 8, 'R') $$,
  '42501', null, 'customer: cannot insert brands');
select is(pg_temp.rows_changed($$ update public.brands set card_slots = 6 $$), 0,
  'customer: cannot update brands');
select is(pg_temp.rows_changed($$ update public.cafes set status = 'paused' $$), 0,
  'customer: cannot update cafés');
select is(pg_temp.rows_changed($$ delete from public.cafes $$), 0, 'customer: cannot delete cafés');
select throws_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Ayesha') $$,
  '42501', null, 'customer: cannot make themselves staff');
select throws_ok($$ insert into public.admins (user_id) values ('11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'customer: cannot make themselves an admin');
select is(public.is_admin(), false, 'customer: is_admin() is false');
select is(public.is_staff_at('c1000000-0000-4000-8000-000000000001'), false, 'customer: is_staff_at() is false');
select is((select count(*)::int from public.staff_cafe_ids()), 0, 'customer: staff_cafe_ids() is empty');
select is(public.is_owner_at('c1000000-0000-4000-8000-000000000001'), false, 'customer: is_owner_at() is false');
select throws_ok($$ select * from private.staff_pins $$, '42501', null, 'customer: cannot read staff PINs');
select throws_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000011', '9999') $$,
  '42501', null, 'customer: cannot set a staff PIN');
select throws_ok($$ select private.check_staff_pin('f1000000-0000-4000-8000-000000000011', '1111') $$,
  '42501', null, 'customer: cannot call the PIN check');

reset role;
select results_eq(
  $$ select display_name, show_name, hidden_from_boards from public.users
      where id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values ('Ayesha'::text, true, true) $$,
  'customer: their own update was saved');
select is((select display_name from public.users where id = '22222222-2222-4222-8222-222222222222'), null,
  'customer: the other user was not changed');

-- =============================================================================
-- barista at the paused café (café A) trying the draft café (café B)
-- =============================================================================
select pg_temp.login('22222222-2222-4222-8222-222222222222');

select set_eq($$ select id from public.cafes where id::text like 'c1000000-%' $$,
  $$ values ('c1000000-0000-4000-8000-000000000001'::uuid), ('c1000000-0000-4000-8000-000000000002'::uuid) $$,
  'barista: reads live cafés and their own café, even when it is paused');
select is((select count(*)::int from public.cafes where id = 'c1000000-0000-4000-8000-000000000003'), 0,
  'barista: cannot read another café that is not live');
select set_eq($$ select id from public.brands where id::text like 'b1000000-%' $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid), ('b1000000-0000-4000-8000-000000000002'::uuid) $$,
  'barista: reads their own café''s brand');
select results_eq($$ select id from public.cafe_staff $$,
  $$ values ('f1000000-0000-4000-8000-000000000002'::uuid) $$,
  'barista: reads only their own cafe_staff row, not colleagues at the same café');
select results_eq($$ select id from public.users $$,
  $$ values ('22222222-2222-4222-8222-222222222222'::uuid) $$,
  'barista: reads only their own users row, not customers');
select results_eq($$ select id from public.devices $$,
  $$ values ('d1000000-0000-4000-8000-000000000002'::uuid) $$,
  'barista: reads only their own devices');
select throws_ok($$ select * from private.device_secrets $$, '42501', null,
  'barista: cannot read device secrets');
select is(public.is_staff_at('c1000000-0000-4000-8000-000000000002'), true, 'barista: is_staff_at(own café) is true');
select is(public.is_staff_at('c1000000-0000-4000-8000-000000000003'), false, 'barista: is_staff_at(other café) is false');
select results_eq($$ select * from public.staff_cafe_ids() $$,
  $$ values ('c1000000-0000-4000-8000-000000000002'::uuid) $$,
  'barista: staff_cafe_ids() lists only their café');
select is(public.is_admin(), false, 'barista: is_admin() is false');
select is(pg_temp.rows_changed($$ update public.cafes set name = 'Renamed'
            where id = 'c1000000-0000-4000-8000-000000000002' $$), 0,
  'barista: cannot edit their own café');
select is(pg_temp.rows_changed($$ update public.brands set card_slots = 12 $$), 0,
  'barista: cannot edit their brand');
select throws_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name) values
  ('c1000000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222', 'Usman') $$,
  '42501', null, 'barista: cannot add themselves to another café');
select is(pg_temp.rows_changed($$ update public.cafe_staff set role = 'owner' $$), 0,
  'barista: cannot make themselves an owner');
select is(public.is_owner_at('c1000000-0000-4000-8000-000000000002'), false, 'barista: is_owner_at(own café) is false');
select throws_ok($$ select * from private.staff_pins $$, '42501', null, 'barista: cannot read staff PINs');
select throws_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000002', '9999') $$,
  '42501', null, 'barista: cannot set their own PIN');

reset role;

-- =============================================================================
-- staff member removed from the draft café
-- =============================================================================
select pg_temp.login('33333333-3333-4333-8333-333333333333');

select is((select count(*)::int from public.cafes where id = 'c1000000-0000-4000-8000-000000000003'), 0,
  'removed staff: can no longer read their old café');
select is(public.is_staff_at('c1000000-0000-4000-8000-000000000003'), false,
  'removed staff: is_staff_at() is false');
select is((select count(*)::int from public.staff_cafe_ids()), 0, 'removed staff: staff_cafe_ids() is empty');

reset role;

-- =============================================================================
-- owner of the live café, signed in with their own account
-- =============================================================================
select pg_temp.login('55555555-5555-4555-8555-555555555555');

select is(public.is_owner_at('c1000000-0000-4000-8000-000000000001'), true, 'owner: is_owner_at(own café) is true');
select is(public.is_owner_at('c1000000-0000-4000-8000-000000000002'), false, 'owner: is_owner_at(other café) is false');
select is(public.is_staff_at('c1000000-0000-4000-8000-000000000001'), true, 'owner: is_staff_at(own café) is true');
select results_eq(
  $$ select display_name, role::text, user_id is null from public.cafe_staff order by display_name $$,
  $$ values ('Bilal'::text, 'barista'::text, true), ('Hina', 'owner', false) $$,
  'owner: reads names and roles of current staff at their café, including baristas with no account');
select is((select count(*)::int from public.cafe_staff where display_name = 'Old Hand'), 0,
  'owner: does not see removed staff');
select is((select count(*)::int from public.cafe_staff where cafe_id <> 'c1000000-0000-4000-8000-000000000001'), 0,
  'owner: does not see staff at other cafés');
select throws_ok($$ select * from private.staff_pins $$, '42501', null, 'owner: cannot read staff PINs');
select throws_ok($$ select private.check_staff_pin('f1000000-0000-4000-8000-000000000011', '1111') $$,
  '42501', null, 'owner: cannot call the PIN check');
select throws_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000011', '9999') $$,
  '42501', null, 'owner: cannot set PINs (the Commotion team does in Phase 1)');
select throws_ok($$ insert into public.cafe_staff (cafe_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', 'New Barista') $$,
  '42501', null, 'owner: cannot add staff yet (the Commotion team does in Phase 1)');
select is(pg_temp.rows_changed($$ update public.cafe_staff set removed_at = now()
            where id = 'f1000000-0000-4000-8000-000000000011' $$), 0,
  'owner: cannot remove staff yet');
select is(pg_temp.rows_changed($$ update public.cafe_staff set display_name = 'Bilal A'
            where id = 'f1000000-0000-4000-8000-000000000011' $$), 0,
  'owner: cannot rename staff yet');

reset role;

-- =============================================================================
-- admin (Commotion team)
-- =============================================================================
select pg_temp.login('44444444-4444-4444-8444-444444444444');

select is(public.is_admin(), true, 'admin: is_admin() is true');
select is((select count(*)::int from public.cafes where id::text like 'c1000000-%'), 3,
  'admin: reads every café, whatever its status');
select is((select count(*)::int from public.brands where id::text like 'b1000000-%'), 2, 'admin: reads every brand');
select is((select count(*)::int from public.users where id::text ~ '^(1111|2222|3333|4444|5555)'), 5, 'admin: reads every user');
select is((select count(*)::int from public.devices), 2, 'admin: reads every device');
select is((select count(*)::int from public.cafe_staff where id::text like 'f1000000-%'), 6,
  'admin: reads every cafe_staff row, removed ones too');
select throws_ok($$ select * from private.device_secrets $$, '42501', null,
  'admin: cannot read device secrets either');
select lives_ok($$ insert into public.brands (id, name, card_slots, reward_text)
  values ('b1000000-0000-4000-8000-000000000003', 'New Brand', 10, '10 punches = 1 free drink') $$,
  'admin: adds a brand');
select lives_ok($$ insert into public.cafes (has_card, brand_id, name, location, area)
  values (true, 'b1000000-0000-4000-8000-000000000003', 'New Café',
          extensions.st_point(74.30, 31.50, 4326)::extensions.geography, 'Johar Town') $$,
  'admin: adds a café');
select is(pg_temp.rows_changed($$ update public.cafes set status = 'live'
            where id = 'c1000000-0000-4000-8000-000000000003' $$), 1,
  'admin: changes a café''s status');
select lives_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name, role)
  values ('c1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Ayesha', 'owner') $$,
  'admin: adds an owner');
select lives_ok($$ insert into public.cafe_staff (id, cafe_id, display_name)
  values ('f1000000-0000-4000-8000-000000000021', 'c1000000-0000-4000-8000-000000000001', 'Kamran') $$,
  'admin: adds a barista with no app account');
select lives_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000021', '2468') $$,
  'admin: sets a PIN');
select lives_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000011', '9090') $$,
  'admin: replaces a PIN');
select throws_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000021', '12a4') $$,
  '22023', null, 'admin: a PIN must be 4 digits');
select throws_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000021', '12345') $$,
  '22023', null, 'admin: a 5 digit PIN is rejected');
select throws_ok($$ select public.set_staff_pin(gen_random_uuid(), '1234') $$,
  'P0002', null, 'admin: cannot set a PIN for staff who do not exist');
select throws_ok($$ select * from private.staff_pins $$, '42501', null,
  'admin: cannot read staff PINs, even after setting one');
select throws_ok($$ select private.check_staff_pin('f1000000-0000-4000-8000-000000000021', '2468') $$,
  '42501', null, 'admin: cannot call the PIN check');
select is(pg_temp.rows_changed($$ update public.cafe_staff set removed_at = now()
            where user_id = '22222222-2222-4222-8222-222222222222' $$), 1,
  'admin: removes staff');
select throws_ok($$ insert into public.admins (user_id, added_by)
  values ('11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444') $$,
  '42501', null, 'admin: adds another admin with a one-time link only');
select is(pg_temp.rows_changed($$ update public.users set display_name = 'Changed by admin'
            where id = '22222222-2222-4222-8222-222222222222' $$), 0,
  'admin: cannot edit another user''s profile');

reset role;

-- The PINs the admin set are stored hashed and check correctly (as server code would).
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000021', '2468'), true,
  'PIN set by the admin checks correctly');
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000011', '9090'), true,
  'the replaced PIN works');
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000011', '1111'), false,
  'the old PIN no longer works');
select ok((select pin_hash not like '%2468%' and pin_hash like '$2%' from private.staff_pins
            where cafe_staff_id = 'f1000000-0000-4000-8000-000000000021'),
  'the PIN is stored as a bcrypt hash, not in plain text');

-- =============================================================================
-- server code (service role)
-- =============================================================================
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
set local role service_role;

select lives_ok($$ select public.set_staff_pin('f1000000-0000-4000-8000-000000000013', '7777') $$,
  'service role: sets a PIN');
select is((select count(*)::int from public.cafe_staff where id::text like 'f1000000-%'), 7,
  'service role: reads every cafe_staff row');

reset role;
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000013', '7777'), true,
  'PIN set by the service role checks correctly');

select * from finish();
rollback;
