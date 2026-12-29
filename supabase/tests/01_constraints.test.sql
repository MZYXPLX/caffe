-- Check constraints, enums, uniqueness and not-null rules on the M2a tables.
-- Runs as the postgres role, so row-level security does not get in the way.
begin;
create extension if not exists pgtap with schema extensions;
select plan(57);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, phone) values
  ('11111111-1111-4111-8111-111111111111', '923001110001'),
  ('22222222-2222-4222-8222-222222222222', '923001110002');

insert into public.brands (id, name, card_slots, reward_text)
values ('b1000000-0000-4000-8000-000000000001', 'Test Brand', 8, '8 punches = 1 free drink');

insert into public.cafes (has_card, id, brand_id, name, location, area)
values (true, 'c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
        'Test Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III');

insert into public.devices (id, user_id, platform)
values ('d1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'android');

-- brands ------------------------------------------------------------------
select throws_ok($$ insert into public.brands (name, card_slots, reward_text) values ('B', 5, 'R') $$,
  '23514', null, 'brands: card_slots below 6 is rejected');
select throws_ok($$ insert into public.brands (name, card_slots, reward_text) values ('B', 13, 'R') $$,
  '23514', null, 'brands: card_slots above 12 is rejected');
select lives_ok($$ insert into public.brands (name, card_slots, reward_text) values ('B6', 6, 'R') $$,
  'brands: card_slots 6 is allowed');
select lives_ok($$ insert into public.brands (name, card_slots, reward_text) values ('B12', 12, 'R') $$,
  'brands: card_slots 12 is allowed');
select throws_ok($$ insert into public.brands (name, card_slots, reward_text, max_drinks_per_scan) values ('B', 8, 'R', 0) $$,
  '23514', null, 'brands: max_drinks_per_scan 0 is rejected');
select throws_ok($$ insert into public.brands (name, card_slots, reward_text, max_drinks_per_scan) values ('B', 8, 'R', 21) $$,
  '23514', null, 'brands: max_drinks_per_scan above 20 is rejected');
select lives_ok($$ insert into public.brands (name, card_slots, reward_text, max_drinks_per_scan) values ('B1', 8, 'R', 1) $$,
  'brands: max_drinks_per_scan 1 is allowed');
select is((select max_drinks_per_scan from public.brands where id = 'b1000000-0000-4000-8000-000000000001'),
  20::smallint, 'brands: max_drinks_per_scan defaults to 20 (D23)');
select throws_ok($$ insert into public.brands (name, card_slots, reward_text) values ('  ', 8, 'R') $$,
  '23514', null, 'brands: blank name is rejected');
select throws_ok($$ insert into public.brands (name, card_slots, reward_text) values ('B', 8, '') $$,
  '23514', null, 'brands: blank reward_text is rejected');
select throws_ok($$ insert into public.brands (name, card_slots) values ('B', 8) $$,
  '23502', null, 'brands: reward_text is required');

-- cafes -------------------------------------------------------------------
select throws_ok($$ insert into public.cafes (brand_id, name, location, area, hours)
  values ('b1000000-0000-4000-8000-000000000001', 'C', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'A', '[]') $$,
  '23514', null, 'cafes: hours that are not a JSON object are rejected');
select throws_ok($$ insert into public.cafes (brand_id, name, location, area, status)
  values ('b1000000-0000-4000-8000-000000000001', 'C', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'A', 'closed') $$,
  '22P02', null, 'cafes: status outside draft, live, paused is rejected');
select throws_ok($$ insert into public.cafes (brand_id, name, location, area)
  values ('b1000000-0000-4000-8000-000000000001', ' ', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'A') $$,
  '23514', null, 'cafes: blank name is rejected');
select throws_ok($$ insert into public.cafes (brand_id, name, location, area)
  values ('b1000000-0000-4000-8000-000000000001', 'C', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, '') $$,
  '23514', null, 'cafes: blank area is rejected');
select throws_ok($$ insert into public.cafes (brand_id, name, location, area, city)
  values ('b1000000-0000-4000-8000-000000000001', 'C', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'A', '') $$,
  '23514', null, 'cafes: blank city is rejected');
select throws_ok($$ insert into public.cafes (brand_id, name, area)
  values ('b1000000-0000-4000-8000-000000000001', 'C', 'A') $$,
  '23502', null, 'cafes: location is required');
select throws_ok($$ insert into public.cafes (brand_id, name, location, area)
  values (gen_random_uuid(), 'C', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'A') $$,
  '23503', null, 'cafes: brand must exist');
select throws_ok($$ delete from public.brands where id = 'b1000000-0000-4000-8000-000000000001' $$,
  '23503', null, 'cafes: a brand with cafés cannot be deleted');
select results_eq(
  $$ select city, status::text, hours, photos from public.cafes where id = 'c1000000-0000-4000-8000-000000000001' $$,
  $$ values ('Lahore'::text, 'draft'::text, '{}'::jsonb, '{}'::text[]) $$,
  'cafes: city defaults to Lahore, status to draft, hours and photos to empty');
select is((select extensions.geometrytype(location::extensions.geometry) from public.cafes
            where id = 'c1000000-0000-4000-8000-000000000001'), 'POINT',
  'cafes: location is a point');
select ok(exists (select 1 from pg_indexes where tablename = 'cafes' and indexname = 'cafes_location_gist'
                    and indexdef ilike '%using gist%'),
  'cafes: location has a GiST index');

-- cafe_staff --------------------------------------------------------------
select lives_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Usman') $$,
  'cafe_staff: a staff row with an account can be added');
select is((select role::text from public.cafe_staff where user_id = '22222222-2222-4222-8222-222222222222'),
  'barista', 'cafe_staff: role defaults to barista');
select throws_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Usman 2') $$,
  '23505', null, 'cafe_staff: unique on (cafe_id, user_id) for staff with an account');
select throws_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name, role) values
  ('c1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Ali', 'manager') $$,
  '22P02', null, 'cafe_staff: role outside owner, barista is rejected');
select throws_ok($$ update public.cafe_staff set removed_at = created_at - interval '1 day'
  where user_id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'cafe_staff: removed_at before created_at is rejected');
select lives_ok($$ insert into public.cafe_staff (id, cafe_id, display_name) values
  ('f1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'Bilal') $$,
  'cafe_staff: a barista without an app account can be added');
select lives_ok($$ insert into public.cafe_staff (cafe_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', 'Sana') $$,
  'cafe_staff: more than one barista without an account at a café');
select throws_ok($$ insert into public.cafe_staff (cafe_id, display_name, role) values
  ('c1000000-0000-4000-8000-000000000001', 'Hina', 'owner') $$,
  '23514', null, 'cafe_staff: an owner must have an app account');
select lives_ok($$ insert into public.cafe_staff (cafe_id, user_id, display_name, role) values
  ('c1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Hina', 'owner') $$,
  'cafe_staff: an owner with an account can be added');
select throws_ok($$ insert into public.cafe_staff (cafe_id) values ('c1000000-0000-4000-8000-000000000001') $$,
  '23502', null, 'cafe_staff: display_name is required');
select throws_ok($$ insert into public.cafe_staff (cafe_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', '  ') $$,
  '23514', null, 'cafe_staff: blank display_name is rejected');
select throws_ok($$ insert into public.cafe_staff (cafe_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', repeat('a', 41)) $$,
  '23514', null, 'cafe_staff: display_name over 40 characters is rejected');
select lives_ok($$ insert into public.cafe_staff (cafe_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', repeat('a', 40)) $$,
  'cafe_staff: display_name of 40 characters is allowed');
select throws_ok($$ insert into public.cafe_staff (cafe_id, display_name) values
  ('c1000000-0000-4000-8000-000000000001', 'bilal ') $$,
  '23505', null, 'cafe_staff: two current staff at a café cannot share a name, whatever the case');
select lives_ok($$ update public.cafe_staff set removed_at = now() where display_name = 'Sana';
  insert into public.cafe_staff (cafe_id, display_name) values ('c1000000-0000-4000-8000-000000000001', 'Sana') $$,
  'cafe_staff: a name can be reused once the earlier staff member is removed');

-- staff PINs --------------------------------------------------------------
select throws_ok($$ insert into private.staff_pins (cafe_staff_id, pin_hash)
  values ('f1000000-0000-4000-8000-000000000001', '1234') $$,
  '23514', null, 'staff_pins: a PIN stored in plain text is rejected');
select lives_ok($$ insert into private.staff_pins (cafe_staff_id, pin_hash)
  values ('f1000000-0000-4000-8000-000000000001', extensions.crypt('4821', extensions.gen_salt('bf'))) $$,
  'staff_pins: a bcrypt hash is stored');
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000001', '4821'), true,
  'check_staff_pin: the right PIN matches');
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000001', '4822'), false,
  'check_staff_pin: a wrong PIN does not match');
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000001', '48211'), false,
  'check_staff_pin: a PIN that is not 4 digits does not match');
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000001', null), false,
  'check_staff_pin: no PIN does not match');
select is(private.check_staff_pin(gen_random_uuid(), '4821'), false,
  'check_staff_pin: an unknown staff member does not match');
update public.cafe_staff set removed_at = now() where id = 'f1000000-0000-4000-8000-000000000001';
select is(private.check_staff_pin('f1000000-0000-4000-8000-000000000001', '4821'), false,
  'check_staff_pin: a removed staff member''s PIN no longer works');

-- users -------------------------------------------------------------------
select throws_ok($$ insert into auth.users (id, phone) values (gen_random_uuid(), '14155550100') $$,
  '23514', null, 'users: a non +92 phone is rejected (sign-up fails)');
select throws_ok($$ insert into auth.users (id, phone) values (gen_random_uuid(), '924235761234') $$,
  '23514', null, 'users: a +92 landline is rejected');
select throws_ok($$ insert into auth.users (id, phone) values (gen_random_uuid(), '9230011100012') $$,
  '23514', null, 'users: a +92 number with too many digits is rejected');
select throws_ok($$ update public.users set phone = '+923001110001'
  where id = '22222222-2222-4222-8222-222222222222' $$,
  '23505', null, 'users: phone is unique');
select throws_ok($$ update public.users set display_name = '   '
  where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null, 'users: blank display_name is rejected');
select throws_ok($$ update public.users set display_name = repeat('a', 61)
  where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null, 'users: display_name over 60 characters is rejected');
select lives_ok($$ update public.users set display_name = 'Ayesha K'
  where id = '11111111-1111-4111-8111-111111111111' $$,
  'users: a normal display_name is allowed');

-- devices -----------------------------------------------------------------
select throws_ok($$ insert into public.devices (user_id, platform)
  values ('11111111-1111-4111-8111-111111111111', 'windows') $$,
  '22P02', null, 'devices: platform outside android, ios is rejected');
select throws_ok($$ update public.devices set revoked_at = created_at - interval '1 day'
  where id = 'd1000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'devices: revoked_at before created_at is rejected');
select hasnt_column('public', 'devices', 'totp_secret', 'devices: the public table has no secret column');
select throws_ok($$ insert into private.device_secrets (device_id, totp_secret)
  values ('d1000000-0000-4000-8000-000000000001', '\x0102'::bytea) $$,
  '23514', null, 'device_secrets: a secret shorter than 20 bytes is rejected');
select lives_ok($$ insert into private.device_secrets (device_id, totp_secret)
  values ('d1000000-0000-4000-8000-000000000001', extensions.gen_random_bytes(20)) $$,
  'device_secrets: a 20 byte secret is stored');

select * from finish();
rollback;
