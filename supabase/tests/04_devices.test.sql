-- M2b device registration: register_device() and revoke_device(). Own devices only, the secret
-- is returned once and never readable again through the API, revoke works, anon is refused. A
-- person has one phone: registering another revokes the one before.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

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
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Results kept between steps. Writable by the client roles so tests can stash values.
create table pg_temp.got (k text primary key, device_id uuid, secret text);
grant all on pg_temp.got to anon, authenticated;

insert into auth.users (id, phone) values
  ('a1111111-1111-4111-8111-111111111111', '923002220001'),
  ('a2222222-2222-4222-8222-222222222222', '923002220002');

-- base32 ----------------------------------------------------------------------
select is(private.base32_encode(''::bytea), '', 'base32: empty input');
select is(private.base32_encode(convert_to('f', 'UTF8')), 'MY', 'base32: RFC 4648 vector f');
select is(private.base32_encode(convert_to('foobar', 'UTF8')), 'MZXW6YTBOI',
  'base32: RFC 4648 vector foobar');

-- Privileges ----------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.register_device(public.device_platform)', 'execute'),
  'anon cannot execute register_device');
select ok(not has_function_privilege('anon', 'public.revoke_device(uuid)', 'execute'),
  'anon cannot execute revoke_device');
select ok(has_function_privilege('authenticated', 'public.register_device(public.device_platform)', 'execute'),
  'authenticated can execute register_device');
select ok(not has_function_privilege('authenticated', 'private.base32_encode(bytea)', 'execute'),
  'authenticated cannot execute private.base32_encode');

-- anon is refused -----------------------------------------------------------------
select pg_temp.login_anon();
select throws_ok($$ select * from public.register_device('android') $$, '42501', null,
  'anon: register_device is refused');
select throws_ok($$ select public.revoke_device(gen_random_uuid()) $$, '42501', null,
  'anon: revoke_device is refused');

-- Customer A registers two phones ---------------------------------------------------
select pg_temp.login('a1111111-1111-4111-8111-111111111111');
insert into pg_temp.got select 'a1', device_id, totp_secret from public.register_device('android');
insert into pg_temp.got select 'a2', device_id, totp_secret from public.register_device('ios');

select ok((select secret ~ '^[A-Z2-7]{32}$' from pg_temp.got where k = 'a1'),
  'register: secret is 32 base32 characters (20 random bytes)');
select isnt((select secret from pg_temp.got where k = 'a1'), (select secret from pg_temp.got where k = 'a2'),
  'register: each device gets its own secret');
select results_eq(
  $$ select id, platform::text, revoked_at is null from public.devices order by platform $$,
  $$ select device_id, p, active from pg_temp.got join (values ('a1', 'android', false), ('a2', 'ios', true)) v(k2, p, active)
       on k = k2 order by p $$,
  'register: both devices are listed for their owner, and only the new one is active');
select throws_ok($$ select * from private.device_secrets $$, '42501', null,
  'customer: still cannot read device secrets after registering');
select ok(not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'devices' and column_name like '%secret%'),
  'devices has no secret column for the API to expose');

-- Customer B cannot see or revoke A's devices --------------------------------------
select pg_temp.login('a2222222-2222-4222-8222-222222222222');
select is((select count(*)::int from public.devices), 0, 'customer B: sees none of A''s devices');
select throws_ok(
  format('select public.revoke_device(%L)', (select device_id from pg_temp.got where k = 'a2')),
  'P0002', null, 'customer B: cannot revoke A''s device');
insert into pg_temp.got select 'b1', device_id, totp_secret from public.register_device('android');
select is((select count(*)::int from public.devices), 1, 'customer B: sees only their own new device');

select pg_temp.as_postgres();
select is((select user_id from public.devices where id = (select device_id from pg_temp.got where k = 'b1')),
  'a2222222-2222-4222-8222-222222222222'::uuid, 'register: the device belongs to the caller');
select is((select revoked_at from public.devices where id = (select device_id from pg_temp.got where k = 'a2')),
  null, 'A''s device is untouched by B''s attempt and by B''s own phone');
select is((select count(*)::int from private.device_secrets
    where device_id = (select device_id from pg_temp.got where k = 'a1')), 0,
  'register: the secret of the phone before is deleted');
select is(
  (select private.base32_encode(totp_secret) from private.device_secrets
    where device_id = (select device_id from pg_temp.got where k = 'a2')),
  (select secret from pg_temp.got where k = 'a2'),
  'the stored secret matches the one returned once');
select is((select octet_length(totp_secret) from private.device_secrets
    where device_id = (select device_id from pg_temp.got where k = 'a2')), 20,
  'the stored secret is 20 bytes');

-- A revokes one phone ---------------------------------------------------------------
select pg_temp.login('a1111111-1111-4111-8111-111111111111');
select lives_ok(
  format('select public.revoke_device(%L)', (select device_id from pg_temp.got where k = 'a2')),
  'customer A: revokes their own device');
select ok((select revoked_at is not null from public.devices
    where id = (select device_id from pg_temp.got where k = 'a2')),
  'revoke: revoked_at is set');
select ok((select revoked_at is not null from public.devices
    where id = (select device_id from pg_temp.got where k = 'a1')),
  'revoke: the phone before does not come back');
select lives_ok(
  format('select public.revoke_device(%L)', (select device_id from pg_temp.got where k = 'a2')),
  'revoke: calling it again is harmless');
select throws_ok($$ select public.revoke_device(gen_random_uuid()) $$, 'P0002', null,
  'revoke: an unknown device raises not found');
select throws_ok($$ update public.devices set revoked_at = null $$, '42501', null,
  'customer: cannot un-revoke a device directly');

select pg_temp.as_postgres();
select is((select count(*)::int from private.device_secrets
    where device_id = (select device_id from pg_temp.got where k = 'a2')), 0,
  'revoke: the secret is deleted');
select ok((select revoked_at is null from public.devices
    where id = (select device_id from pg_temp.got where k = 'b1')),
  'revoke: somebody else''s phone stays active');
select is((select count(*)::int from private.device_secrets
    where device_id = (select device_id from pg_temp.got where k = 'b1')), 1,
  'revoke: and keeps its secret');

-- The service role has no user, so it cannot register on someone's behalf by accident.
set local role service_role;
select throws_ok($$ select * from public.register_device('android') $$, '42501', null,
  'service role without a user: register_device is refused');

select * from finish();
rollback;
