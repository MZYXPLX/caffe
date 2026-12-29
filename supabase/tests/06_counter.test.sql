-- M2c counter phone (D44): only an owner sets a phone up as the counter; the phone then works
-- with no user session, authorised only by its counter secret, staff PINs and shift tokens.
-- Every refusal case is here: wrong caller, unknown or revoked phone, other café's or removed
-- staff, missing or wrong PIN, lockout, ended, expired and revoked shifts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(74);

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

create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
end $$;

-- Values carried between statements (secrets and tokens), kept for this transaction only.
create function pg_temp.put(k text, v text) returns void language sql as $$
  select set_config('caffe_test.' || k, coalesce(v, ''), true)
$$;
create function pg_temp.got(k text) returns text language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')
$$;

-- One unlock attempt, as (status, attempts_left), remembering the token when there is one.
create function pg_temp.unlock(secret_key text, staff uuid, pin text, token_key text default null)
returns text language plpgsql as $$
declare
  r record;
begin
  select * into r from public.counter_unlock(pg_temp.got(secret_key), staff, pin);
  if token_key is not null and r.shift_token is not null then
    perform pg_temp.put(token_key, r.shift_token);
  end if;
  return r.status || coalesce(':' || r.attempts_left, '');
end $$;

-- An owner sets up a counter phone, remembering its secret and id.
create function pg_temp.register(cafe uuid, secret_key text, device_key text)
returns void language plpgsql as $$
declare
  r record;
begin
  select * into r from public.register_counter_device(cafe);
  perform pg_temp.put(secret_key, r.counter_secret);
  perform pg_temp.put(device_key, r.counter_device_id::text);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- 6201 customer, 6202 owner of café one, 6203 admin, 6204 barista at café one with an account,
-- 6205 owner of café two, 6206 removed owner of café one.
insert into auth.users (id, phone) values
  ('62010000-0000-4000-8000-000000000001', '923006200001'),
  ('62010000-0000-4000-8000-000000000002', '923006200002'),
  ('62010000-0000-4000-8000-000000000003', '923006200003'),
  ('62010000-0000-4000-8000-000000000004', '923006200004'),
  ('62010000-0000-4000-8000-000000000005', '923006200005'),
  ('62010000-0000-4000-8000-000000000006', '923006200006');

insert into public.admins (user_id) values ('62010000-0000-4000-8000-000000000003');

insert into public.brands (id, name, card_slots, reward_text) values
  ('b6200000-0000-4000-8000-000000000001', 'Counter Brand', 8, '8 punches = 1 free drink');

insert into public.cafes (has_card, id, brand_id, name, location, area, status) values
  (true, 'c6200000-0000-4000-8000-000000000001', 'b6200000-0000-4000-8000-000000000001', 'Counter Café One',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live'),
  (true, 'c6200000-0000-4000-8000-000000000002', 'b6200000-0000-4000-8000-000000000001', 'Counter Café Two',
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', 'live');

-- Café one: Hina (owner, 5555), Bilal (1111), Sana (no PIN), Omar (removed, 2222),
-- Ayesha (barista with an account, 3333), Faraz (removed owner). Café two: Zoya (4444), Danish (owner).
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, removed_at) values
  ('f6200000-0000-4000-8000-000000000001', 'c6200000-0000-4000-8000-000000000001',
   '62010000-0000-4000-8000-000000000002', 'Hina', 'owner', null),
  ('f6200000-0000-4000-8000-000000000002', 'c6200000-0000-4000-8000-000000000001', null, 'Bilal', 'barista', null),
  ('f6200000-0000-4000-8000-000000000003', 'c6200000-0000-4000-8000-000000000001', null, 'Sana', 'barista', null),
  ('f6200000-0000-4000-8000-000000000004', 'c6200000-0000-4000-8000-000000000001', null, 'Omar', 'barista', now()),
  ('f6200000-0000-4000-8000-000000000005', 'c6200000-0000-4000-8000-000000000001',
   '62010000-0000-4000-8000-000000000004', 'Ayesha', 'barista', null),
  ('f6200000-0000-4000-8000-000000000007', 'c6200000-0000-4000-8000-000000000001',
   '62010000-0000-4000-8000-000000000006', 'Faraz', 'owner', now()),
  ('f6200000-0000-4000-8000-000000000006', 'c6200000-0000-4000-8000-000000000002', null, 'Zoya', 'barista', null),
  ('f6200000-0000-4000-8000-000000000008', 'c6200000-0000-4000-8000-000000000002',
   '62010000-0000-4000-8000-000000000005', 'Danish', 'owner', null);

insert into private.staff_pins (cafe_staff_id, pin_hash) values
  ('f6200000-0000-4000-8000-000000000001', extensions.crypt('5555', extensions.gen_salt('bf'))),
  ('f6200000-0000-4000-8000-000000000002', extensions.crypt('1111', extensions.gen_salt('bf'))),
  ('f6200000-0000-4000-8000-000000000004', extensions.crypt('2222', extensions.gen_salt('bf'))),
  ('f6200000-0000-4000-8000-000000000005', extensions.crypt('3333', extensions.gen_salt('bf'))),
  ('f6200000-0000-4000-8000-000000000006', extensions.crypt('4444', extensions.gen_salt('bf')));

-- Grants -----------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.register_counter_device(uuid)', 'execute'),
  'anon cannot call register_counter_device');
select ok(not has_function_privilege('anon', 'public.revoke_counter_device(uuid)', 'execute'),
  'anon cannot call revoke_counter_device');
select ok(has_function_privilege('anon', 'public.counter_unlock(text, uuid, text)', 'execute'),
  'anon can call counter_unlock (authorised by its secrets)');
select ok(not has_table_privilege('authenticated', 'public.counter_devices', 'insert')
      and not has_table_privilege('authenticated', 'public.counter_devices', 'update')
      and not has_table_privilege('authenticated', 'public.counter_devices', 'delete'),
  'clients cannot write counter_devices directly');

-- Setting up a counter: who may --------------------------------------------------
select pg_temp.login_anon();
select throws_ok($$ select * from public.register_counter_device('c6200000-0000-4000-8000-000000000001') $$,
  '42501', null, 'anon: cannot set up a counter phone');
select throws_ok($$ select * from public.counter_devices $$,
  '42501', null, 'anon: cannot read counter phones');
select throws_ok($$ select * from private.staff_shifts $$,
  '42501', null, 'anon: cannot reach shifts in the private schema');
select throws_ok($$ select private.live_shift('x') $$,
  '42501', null, 'anon: cannot call private helpers');

select pg_temp.login('62010000-0000-4000-8000-000000000001');
select throws_ok($$ select * from public.register_counter_device('c6200000-0000-4000-8000-000000000001') $$,
  '42501', null, 'customer: cannot set up a counter phone');

select pg_temp.login('62010000-0000-4000-8000-000000000004');
select throws_ok($$ select * from public.register_counter_device('c6200000-0000-4000-8000-000000000001') $$,
  '42501', null, 'barista with an account: cannot set up a counter phone');

select pg_temp.login('62010000-0000-4000-8000-000000000005');
select throws_ok($$ select * from public.register_counter_device('c6200000-0000-4000-8000-000000000001') $$,
  '42501', null, 'owner of another café: cannot set up this café''s counter phone');

select pg_temp.login('62010000-0000-4000-8000-000000000006');
select throws_ok($$ select * from public.register_counter_device('c6200000-0000-4000-8000-000000000001') $$,
  '42501', null, 'removed owner: cannot set up a counter phone');

select pg_temp.login('62010000-0000-4000-8000-000000000003');
select throws_ok($$ select * from public.register_counter_device('c6200000-0000-4000-8000-000000000001') $$,
  '42501', null, 'admin: cannot set up a counter phone (only an owner, on the phone)');

-- The owner sets up two phones.
select pg_temp.login('62010000-0000-4000-8000-000000000002');
select pg_temp.register('c6200000-0000-4000-8000-000000000001', 'secret1', 'device1');
select pg_temp.register('c6200000-0000-4000-8000-000000000001', 'secret2', 'device2');

select matches(pg_temp.got('secret1'), '^[0-9a-f]{64}$', 'owner: setting up a counter returns a 256-bit secret');
select isnt(pg_temp.got('secret1'), pg_temp.got('secret2'), 'each counter phone gets its own secret');
select is((select count(*)::int from public.counter_devices), 2, 'owner: reads their café''s counter phones');
select is((select created_by from public.counter_devices limit 1), '62010000-0000-4000-8000-000000000002'::uuid,
  'the counter phone records the owner who set it up');

select pg_temp.login('62010000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.counter_devices), 0, 'owner of another café: reads none of them');
select pg_temp.login('62010000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.counter_devices), 0, 'barista with an account: reads none of them');
select pg_temp.login('62010000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.counter_devices), 2, 'admin: reads every counter phone');

select pg_temp.as_postgres();
select is((select count(*)::int from private.counter_device_secrets
            where encode(secret_hash, 'hex') in (pg_temp.got('secret1'), pg_temp.got('secret2'))), 0,
  'counter secrets are not stored as given');
select is((select count(*)::int from private.counter_device_secrets
            where secret_hash = extensions.digest(pg_temp.got('secret1'), 'sha256')), 1,
  'counter secrets are stored as their SHA-256 digest');

-- The name list --------------------------------------------------------------------
select pg_temp.login_anon();
select throws_ok($$ select public.counter_staff('not-a-secret') $$,
  'CF001', null, 'name list: an unknown counter secret is refused');
select throws_ok($$ select public.counter_staff(null) $$,
  'CF001', null, 'name list: no counter secret is refused');
select is(public.counter_staff(pg_temp.got('secret1'))->>'cafe_name', 'Counter Café One',
  'name list: gives the café name');
select is(
  (select array_agg(s->>'display_name' order by ord)
     from jsonb_array_elements(public.counter_staff(pg_temp.got('secret1'))->'staff') with ordinality as t(s, ord)),
  array['Ayesha', 'Bilal', 'Hina', 'Sana'],
  'name list: the café''s current staff by name, owners included; not removed staff or other cafés''');
select is(
  (select array_agg(distinct k order by k)
     from jsonb_array_elements(public.counter_staff(pg_temp.got('secret1'))->'staff') as t(s),
          jsonb_object_keys(t.s) as u(k)),
  array['display_name', 'id', 'role'],
  'name list: each entry has only id, display name and role');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(public.counter_staff(pg_temp.got('secret1'))) as u(k)),
  array['cafe_name', 'staff'],
  'name list: nothing else');

-- Unlocking ------------------------------------------------------------------------
select throws_ok(
  $$ select * from public.counter_unlock('not-a-secret', 'f6200000-0000-4000-8000-000000000002', '1111') $$,
  'CF001', null, 'unlock: an unknown counter secret is refused, even with a right PIN');
select throws_ok(
  format($$ select * from public.counter_unlock(%L, 'f6200000-0000-4000-8000-000000000006', '4444') $$, pg_temp.got('secret1')),
  'CF002', null, 'unlock: another café''s staff are refused');
select throws_ok(
  format($$ select * from public.counter_unlock(%L, 'f6200000-0000-4000-8000-000000000004', '2222') $$, pg_temp.got('secret1')),
  'CF002', null, 'unlock: removed staff are refused, even with their old PIN');
select throws_ok(
  format($$ select * from public.counter_unlock(%L, 'f6200000-0000-4000-8000-000000000099', '1111') $$, pg_temp.got('secret1')),
  'CF002', null, 'unlock: an unknown staff id is refused');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000003', '1234'), 'no_pin',
  'unlock: staff without a PIN are told no PIN is set');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '9999'), 'wrong_pin:4',
  'unlock: a wrong PIN is refused, 4 attempts left');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '12a4'), 'wrong_pin:3',
  'unlock: a malformed PIN counts as wrong');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '1111', 'bilal1'), 'ok',
  'unlock: the right PIN opens a shift');
select matches(pg_temp.got('bilal1'), '^[0-9a-f]{64}$', 'unlock: the shift token is 256 bits');
select is(
  (select expires_at from public.counter_unlock(pg_temp.got('secret2'), 'f6200000-0000-4000-8000-000000000005', '3333')),
  now() + interval '12 hours',
  'unlock: a shift lasts 12 hours at most');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '0000'), 'wrong_pin:4',
  'unlock: a right PIN clears earlier wrong ones');

select is((select display_name from public.counter_shift(pg_temp.got('bilal1'))), 'Bilal',
  'shift: the token names the staff member who unlocked');
select is((select cafe_name from public.counter_shift(pg_temp.got('bilal1'))), 'Counter Café One',
  'shift: and their café');
select throws_ok($$ select * from public.counter_shift('not-a-token') $$,
  'CF003', null, 'shift: an unknown token is refused');

select pg_temp.as_postgres();
select is((select count(*)::int from private.staff_shifts where encode(token_hash, 'hex') = pg_temp.got('bilal1')), 0,
  'shift tokens are not stored as given');
select isnt((select last_used_at from public.counter_devices where id = pg_temp.got('device1')::uuid), null,
  'unlock: the counter phone records when it was last used');
select throws_ok(
  $$ insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, expires_at)
     values (extensions.digest('x', 'sha256'), (select id from public.counter_devices limit 1),
             'c6200000-0000-4000-8000-000000000001', 'f6200000-0000-4000-8000-000000000002',
             now() + interval '13 hours') $$,
  '23514', null, 'a shift can never last more than 12 hours');

-- Lockout ------------------------------------------------------------------------------
select pg_temp.login_anon();
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '0001'), 'wrong_pin:3',
  'lockout: third wrong PIN in a row');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '0002'), 'wrong_pin:2',
  'lockout: fourth wrong PIN in a row');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '0003'), 'wrong_pin:1',
  'lockout: fifth attempt is the last');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '0004'), 'locked:0',
  'lockout: the fifth wrong PIN locks their unlock');
select is(
  (select locked_until from public.counter_unlock(pg_temp.got('secret1'), 'f6200000-0000-4000-8000-000000000002', '1111')),
  now() + interval '5 minutes',
  'lockout: even the right PIN is refused for 5 minutes');
select is(pg_temp.unlock('secret2', 'f6200000-0000-4000-8000-000000000002', '1111'), 'locked:0',
  'lockout: holds on every counter phone of the café');
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000001', '5555', 'hina1'), 'ok',
  'lockout: other staff can still unlock');

select pg_temp.as_postgres();
update private.staff_pin_failures set locked_until = now() - interval '1 second'
 where cafe_staff_id = 'f6200000-0000-4000-8000-000000000002';
select pg_temp.login_anon();
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '1111', 'bilal2'), 'ok',
  'lockout: after 5 minutes the right PIN works again');

-- Ending shifts --------------------------------------------------------------------
select throws_ok(format($$ select * from public.counter_shift(%L) $$, pg_temp.got('hina1')),
  'CF003', null, 'shift: a new unlock on the same phone ends the last shift');
select ok(public.counter_lock(pg_temp.got('bilal2')), 'lock: ends an open shift');
select throws_ok(format($$ select * from public.counter_shift(%L) $$, pg_temp.got('bilal2')),
  'CF003', null, 'shift: an ended shift is refused');
select ok(not public.counter_lock(pg_temp.got('bilal2')), 'lock: ending it again changes nothing');
select ok(not public.counter_lock('not-a-token'), 'lock: an unknown token changes nothing');

select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '1111', 'bilal3'), 'ok',
  'unlock: Bilal starts another shift');
select pg_temp.as_postgres();
update private.staff_shifts
   set started_at = now() - interval '13 hours', expires_at = now() - interval '1 hour'
 where token_hash = extensions.digest(pg_temp.got('bilal3'), 'sha256');
select pg_temp.login_anon();
select throws_ok(format($$ select * from public.counter_shift(%L) $$, pg_temp.got('bilal3')),
  'CF003', null, 'shift: an expired shift is refused');

select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000002', '1111', 'bilal4'), 'ok',
  'unlock: and another');
select pg_temp.as_postgres();
update public.cafe_staff set removed_at = now() where id = 'f6200000-0000-4000-8000-000000000002';
select pg_temp.login_anon();
select throws_ok(format($$ select * from public.counter_shift(%L) $$, pg_temp.got('bilal4')),
  'CF003', null, 'shift: removing a staff member ends their shift');

-- Revoking a counter phone -------------------------------------------------------------
select is(pg_temp.unlock('secret1', 'f6200000-0000-4000-8000-000000000001', '5555', 'hina2'), 'ok',
  'unlock: Hina starts a shift before the phone is turned off');

select pg_temp.login('62010000-0000-4000-8000-000000000001');
select throws_ok(format($$ select public.revoke_counter_device(%L) $$, pg_temp.got('device1')),
  '42501', null, 'customer: cannot turn off a counter phone');
select pg_temp.login('62010000-0000-4000-8000-000000000005');
select throws_ok(format($$ select public.revoke_counter_device(%L) $$, pg_temp.got('device1')),
  '42501', null, 'owner of another café: cannot turn off this café''s counter phone');
select throws_ok($$ select public.revoke_counter_device('00000000-0000-4000-8000-000000000000') $$,
  'P0002', null, 'revoke: an unknown counter phone is reported');

select pg_temp.login('62010000-0000-4000-8000-000000000002');
select lives_ok(format($$ select public.revoke_counter_device(%L) $$, pg_temp.got('device1')),
  'owner: turns off their café''s counter phone');
select isnt((select revoked_at from public.counter_devices where id = pg_temp.got('device1')::uuid), null,
  'revoke: the counter phone is marked revoked');

select pg_temp.login_anon();
select throws_ok(format($$ select public.counter_staff(%L) $$, pg_temp.got('secret1')),
  'CF001', null, 'revoked phone: the name list is refused');
select throws_ok(
  format($$ select * from public.counter_unlock(%L, 'f6200000-0000-4000-8000-000000000001', '5555') $$, pg_temp.got('secret1')),
  'CF001', null, 'revoked phone: unlock is refused');
select throws_ok(format($$ select * from public.counter_shift(%L) $$, pg_temp.got('hina2')),
  'CF003', null, 'revoked phone: its open shift ends');
select is(public.counter_staff(pg_temp.got('secret2'))->>'cafe_name', 'Counter Café One',
  'revoke: the café''s other counter phone still works');

select pg_temp.login('62010000-0000-4000-8000-000000000003');
select lives_ok(
  $$ select public.revoke_counter_device(id) from public.counter_devices where revoked_at is null $$,
  'admin: turns off a café''s counter phone');
select pg_temp.login_anon();
select throws_ok(format($$ select public.counter_staff(%L) $$, pg_temp.got('secret2')),
  'CF001', null, 'revoked by an admin: the name list is refused');

select * from finish();
rollback;
