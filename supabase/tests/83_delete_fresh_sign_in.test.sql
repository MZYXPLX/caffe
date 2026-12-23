-- Deleting an account by a fresh Google or Apple sign-in: what counts, for how long, why a sign-in that was
-- just added does not, and that a person without a number has a card and leaves like anybody. Invented names.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '830000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- As person n in the app, with more in the token when given. The answer, or the error's code and detail.
create function pg_temp.act(n integer, q text, more jsonb default '{}') returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated') || more)::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
end $$;

update private.sign_in_settings set phone_codes = false, test_logins = 'none';
insert into auth.users (id, email, phone, created_at, raw_app_meta_data, raw_user_meta_data)

update private.sign_in_settings set phone_codes = false, test_logins = 'none';
-- Accounts of ten days. 4 has a number, 5 is a test login.
insert into auth.users (id, phone, email, created_at, raw_app_meta_data)
select pg_temp.uid(n), case n when 4 then '923008300004' end, case when n <> 4 then 'p' || n || '-83@example.test' end, now() - interval '10 days',
       jsonb_build_object('provider', case n when 4 then 'phone' when 5 then 'email' else 'google' end)
  from generate_series(1, 9) n;
create function pg_temp.sign_in(n integer, provider text, added interval, used interval) returns void language sql as $$
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (provider || '-83-' || n, pg_temp.uid(n), '{}', provider, now() - added, now() - used)
$$;
select pg_temp.sign_in(n, 'google', '10 days', '0') from unnest(array[1, 6, 7, 8]) n;
create function pg_temp.leave(n integer, method text default null, ago interval default '1 minute') returns text language sql as $$
  select pg_temp.act(n, 'select public.delete_my_account()', case when method is null then '{}'::jsonb else jsonb_build_object('amr', jsonb_build_array(
    jsonb_build_object('method', method, 'timestamp', extract(epoch from now() - ago)::bigint))) end)
$$;
create function pg_temp.there(n integer) returns boolean language sql as $$ select exists (select 1 from auth.users where id = pg_temp.uid(n)) $$;

-- A person without a number, at a café ------------------------------------------------------------------
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Fresh Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status)
values (pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Fresh Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Fresh Area', 'Lahore', 'live');
insert into public.cafe_staff (id, cafe_id, display_name) values (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista');
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('a7', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, expires_at)
values (private.secret_digest('tok-83'), pg_temp.id('a7', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now() + interval '1 hour');
select ok(pg_temp.act(1, $$select device_id from public.register_device('ios')$$) ~ '^[0-9a-f-]{36}$', 'their phone has a pass');
select is(public.staff_record_visit('tok-83', 'caffe1:' || d.id || ':' || private.totp_code(s.totp_secret, private.code_window(now())), 2) ->> 'status', 'recorded', 'which a barista scans')
  from public.devices d join private.device_secrets s on s.device_id = d.id where d.user_id = pg_temp.uid(1);

-- What counts --------------------------------------------------------------------------------------------
select is(pg_temp.leave(1), 'CF050 sign_in', 'a token that does not say how it began');
select is(pg_temp.leave(1, 'oauth', '6 minutes'), 'CF050 sign_in', 'a sign-in from before');
select is(pg_temp.leave(1, 'otp') || ', ' || pg_temp.leave(1, 'password') || ', ' || pg_temp.leave(1, 'token_refresh') || ', ' || pg_temp.leave(1, 'magiclink'),
  'CF050 sign_in, CF050 sign_in, CF050 sign_in, CF050 sign_in', 'any other way');
select is(pg_temp.act(1, 'select public.delete_my_account()', '{"amr": ["oauth"]}'), 'CF050 sign_in', 'without a time');
select ok(pg_temp.there(1), 'still there');
select is(pg_temp.leave(1, 'oauth'), '', 'Google or Apple, a minute ago');
select ok(not pg_temp.there(1), 'gone');
select results_eq($$ select phone, stand_in is not null, jsonb_array_length(data -> 'public.visits'), jsonb_array_length(data -> 'auth.identities') from private.archived_accounts where user_id = pg_temp.uid(1) $$,
  $$ values (null::text, true, 1, 1) $$, 'and archived as before');
select is(pg_temp.leave(1, 'oauth'), '42501', 'a second time there is nobody');

-- A sign-in that was only just added -------------------------------------------------------------------
select pg_temp.sign_in(2, 'google', '10 days', '10 days'), pg_temp.sign_in(2, 'apple', '1 hour', '0');
select is(pg_temp.leave(2, 'oauth'), 'CF050 new_sign_in', 'one that was added an hour ago and used now');
update auth.identities set updated_at = now() + interval '1 second' where user_id = pg_temp.uid(2) and provider = 'google';
select is(pg_temp.leave(2, 'oauth'), '', 'the older one, used after it');
select pg_temp.sign_in(3, 'google', '10 days', '10 days'), pg_temp.sign_in(3, 'apple', '25 hours', '0');
select is(pg_temp.leave(3, 'oauth'), '', 'one that was added more than a day ago');
update auth.users set created_at = now() - interval '2 minutes' where id = pg_temp.uid(6);
update auth.identities set created_at = now() - interval '2 minutes' where user_id = pg_temp.uid(6);
select is(pg_temp.leave(6, 'oauth'), '', 'an account that is two minutes old itself');

-- Numbers and test logins, where they are switched on ---------------------------------------------------
select is(pg_temp.leave(4, 'otp'), 'CF050 sign_in', 'a code by phone, switched off');
select is(pg_temp.leave(5, 'password'), 'CF050 sign_in', 'a password where there are no test logins');
update private.sign_in_settings set phone_codes = true, test_logins = 'customer';
select is(pg_temp.leave(4, 'otp', '6 minutes'), 'CF050 code', 'switched on, an old code');
select is(pg_temp.leave(4, 'otp') || pg_temp.leave(5, 'password'), '', 'and fresh ones');
select is(pg_temp.leave(7, 'otp') || ', ' || pg_temp.leave(7, 'password'), 'CF050 sign_in, CF050 sign_in', 'neither helps a Google account');

-- Still in the way --------------------------------------------------------------------------------------
insert into public.cafe_staff (cafe_id, user_id, display_name, role) values (pg_temp.id('c1', 1), pg_temp.uid(8), 'Boss', 'owner');
select is(pg_temp.leave(8, 'oauth'), 'CF051 only_owner', 'the only owner of a café');
select ok(not has_function_privilege('anon', 'public.delete_my_account()', 'execute') and not has_function_privilege('service_role', 'public.delete_my_account()', 'execute')
      and not has_function_privilege('authenticated', 'private.require_fresh_sign_in()', 'execute'), 'only the person themself');

select * from finish();
rollback;
