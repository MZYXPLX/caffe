-- Signing in with Google and Apple: the switches, the terms and 18 or over, the name that comes once, who
-- is refused before an account is made, and undoing an account nobody used. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '800000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

update private.sign_in_settings set phone_codes = false, test_logins = 'none';
insert into auth.users (id, email, phone, created_at, raw_app_meta_data, raw_user_meta_data)
select pg_temp.uid(n), mail, phone, now() - age, jsonb_build_object('provider', provider), data::jsonb from (values
  (1, 'one80@example.test', null, interval '0', 'google', '{"full_name": "Example   Person"}'),
  (2, 'x80@privaterelay.example.test', null, interval '0', 'apple', '{}'),
  (3, null, '923008000003', interval '0', 'phone', '{}'),
  (4, 'four80@example.test', null, interval '0', 'google', '{"full_name": "four80@example.test"}'),
  (5, 'five80@example.test', null, interval '0', 'google', '{}'),
  (6, 'six80@example.test', null, interval '2 days', 'google', '{}'),
  (7, 'seven80@example.test', null, interval '0', 'apple', '{}')
) t(n, mail, phone, age, provider, data);

create function pg_temp.finish(n integer, v text, adult text, name text default null) returns text language sql as $$
  select pg_temp.act(n, format('select public.finish_sign_up(%L, %s, %L)', v, adult, name))
$$;

-- What the sign-in screen asks -------------------------------------------------------------------------
select is(public.sign_in_options(), '{"terms": "2026-12-23", "phone": false, "email": false}'::jsonb, 'closed: Google and Apple only');
update private.sign_in_settings set phone_codes = true, test_logins = 'customer';
select is(public.sign_in_options(), '{"terms": "2026-12-23", "phone": true, "email": true}'::jsonb, 'and with both switched on');
delete from private.sign_in_settings;
select is(public.sign_in_options() - 'terms', '{"phone": false, "email": false}'::jsonb, 'no row at all counts as closed');
insert into private.sign_in_settings default values;
select is((select phone_codes || ' ' || test_logins from private.sign_in_settings), 'false none', 'and so does a new one');
select ok(has_function_privilege('anon', 'public.sign_in_options()', 'execute'), 'before signing in');

-- Finishing ------------------------------------------------------------------------------------------------
select is(pg_temp.act(1, 'select public.my_sign_up()')::jsonb,
  '{"terms": "2026-12-23", "name": null, "finished": false, "test_login": false}'::jsonb, 'just signed in');
select is(pg_temp.finish(1, '2020-01-01', 'true'), '22023 version', 'other terms than the current ones');
select is(pg_temp.finish(1, '2026-12-23', 'false') || ' ' || pg_temp.finish(1, '2026-12-23', 'null'), '22023 adult 22023 adult', 'not 18');
select is((select count(*) from private.app_terms_acceptances where user_id = pg_temp.uid(1)), 0::bigint, 'a refusal keeps nothing');
select is(pg_temp.finish(1, '2026-12-23', 'true')::jsonb,
  '{"terms": null, "name": "Example Person", "finished": true, "test_login": false}'::jsonb, 'Google''s name, without the extra spaces');
select results_eq(
  $$ select version, adult, accepted_at from private.app_terms_acceptances where user_id = pg_temp.uid(1) $$,
  $$ values ('2026-12-23', true, now()) $$, 'the version, 18 or over, and when');
select is(pg_temp.finish(2, '2026-12-23', 'true', '  Zara  M ')::jsonb ->> 'name', 'Zara M', 'Apple''s name, from the app');
select is(pg_temp.finish(2, '2026-12-23', 'true', 'Somebody Else')::jsonb ->> 'name', 'Zara M', 'it never changes a name');
select is(pg_temp.finish(4, '2026-12-23', 'true')::jsonb ->> 'name', null, 'an address is not a name');
select is(pg_temp.finish(4, '2026-12-23', 'true', 'four80@example.test')::jsonb ->> 'name', null, 'nor from the app');
select is(char_length(pg_temp.finish(4, '2026-12-23', 'true', repeat('Long ', 30))::jsonb ->> 'name') <= 60, true, 'a long one is cut');
select is(pg_temp.finish(3, '2026-12-23', 'true')::jsonb, '{"terms": null, "name": null, "finished": true, "test_login": false}'::jsonb, 'an account with a number, once too');

insert into private.app_terms (version) values ('2027-06-01');
select is(pg_temp.act(1, 'select public.my_sign_up()')::jsonb - 'name', '{"terms": "2027-06-01", "finished": true, "test_login": false}'::jsonb, 'a new version asks everybody again');
select ok(not private.accepted_app_terms(pg_temp.uid(1)), 'until they accept it');
select is(pg_temp.finish(1, '2026-12-23', 'true'), '22023 version', 'the old one no longer counts');
select is(pg_temp.finish(1, '2027-06-01', 'true')::jsonb -> 'terms', 'null', 'accepted');
select ok(private.accepted_app_terms(pg_temp.uid(1)), 'which other jobs can ask');

-- Backing out ----------------------------------------------------------------------------------------------
select is(pg_temp.act(5, 'select public.leave_sign_up()'), 'true', 'made just now and never finished');
select is((select count(*) from auth.users where id = pg_temp.uid(5)), 0::bigint, 'the account is gone');
select is(pg_temp.act(5, 'select public.my_sign_up()') || ' ' || pg_temp.finish(5, '2027-06-01', 'true'), '42501 42501', 'and its token is worth nothing');
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.id('a1', 1), 'Eighty Readers', 'eighty-readers', 'Book circle', 'Books', 'Example Area', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a1', 1), pg_temp.uid(7), 'organiser', 'Seven');
select is((select string_agg(pg_temp.act(n, 'select public.leave_sign_up()'), ' ' order by n) from unnest(array[1, 3, 6, 7]) n),
  'false false false false', 'not one that was finished, has a number, is older, or runs something');
select is((select count(*) from auth.users where id in (select pg_temp.uid(n) from unnest(array[1, 3, 6, 7]) n)), 4::bigint, 'they are all there');

-- Before an account is made --------------------------------------------------------------------------------
create function pg_temp.hook(provider text, sub text default 'sub-80') returns text language sql as $$
  select coalesce(r #>> '{error,http_code}' || ' ' || (r #>> '{error,message}'), r::text)
    from private.before_user_created(jsonb_build_object('user', jsonb_build_object(
      'app_metadata', jsonb_build_object('provider', provider), 'user_metadata', jsonb_build_object('sub', sub)))) r
$$;
update private.sign_in_settings set phone_codes = false;
select is(pg_temp.hook('google') || pg_temp.hook('apple'), '{}{}', 'Google and Apple');
select is(pg_temp.hook('google', null), '403 sign_up_closed', 'not without saying who');
select is(pg_temp.hook('email') || ' ' || pg_temp.hook('github'), '403 sign_up_closed 403 sign_up_closed', 'nothing else');
select is(private.before_user_created('{}') #>> '{error,message}', 'sign_up_closed', 'nor something unreadable');
select is(pg_temp.hook('phone'), '403 sign_up_phone_off', 'a number, switched off');
update private.sign_in_settings set phone_codes = true, test_logins = 'staff';
select is(pg_temp.hook('phone'), '{}', 'and switched on');
select is(pg_temp.hook('email'), '403 sign_up_closed', 'an address signs nobody up, also where test logins are');
insert into private.banned_identities (hash) values (private.identity_hash('google', 'sub-banned')), (private.identity_hash('phone', '923008000099'));
select is(pg_temp.hook('google', 'sub-banned') || ' ' || pg_temp.hook('apple', 'sub-banned'), '403 sign_up_banned {}', 'a banned Google account');
select is(private.before_user_created('{"user": {"phone": "923008000099", "app_metadata": {"provider": "phone"}}}') #>> '{error,message}', 'sign_up_banned', 'and a banned number');

-- A sign-in that is added to an account
create function pg_temp.link(n integer, provider text, sub text) returns text language plpgsql as $$
declare
  v_detail text;
begin
  insert into auth.identities (provider_id, user_id, identity_data, provider) values (sub, pg_temp.uid(n), '{}', provider);
  return 'linked';
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return sqlstate || ' ' || sqlerrm || ' ' || v_detail;
end $$;
select is(pg_temp.link(1, 'google', 'sub-banned'), 'PT403 sign_up_banned banned', 'a banned one cannot be added to somebody else''s account');
select is(pg_temp.link(1, 'apple', 'sub-banned') || ' ' || pg_temp.link(1, 'google', 'sub-fine'), 'linked linked', 'any other can');
insert into private.account_bans (user_id, reason) values (pg_temp.uid(6), 'Eighty');
select is(pg_temp.link(6, 'google', 'sub-banned'), 'linked', 'the banned account itself can be put back with its own');
select ok(not has_function_privilege('authenticated', 'private.refuse_banned_identity()', 'execute'), 'nobody calls the trigger');

-- Who may ask what -----------------------------------------------------------------------------------------
select ok(has_schema_privilege('supabase_auth_admin', 'private', 'usage')
      and has_function_privilege('supabase_auth_admin', 'private.before_user_created(jsonb)', 'execute'), 'Supabase Auth may ask');
select ok(not has_function_privilege(r, 'private.before_user_created(jsonb)', 'execute')
      and not has_function_privilege(r, 'private.is_banned_identity(text, text)', 'execute')
      and not has_table_privilege(r, 'private.sign_in_settings', 'select, update')
      and not has_table_privilege(r, 'private.app_terms_acceptances', 'select, insert'), r || ' may not')
  from unnest(array['anon', 'authenticated']) r;
select ok(not has_function_privilege('anon', f, 'execute'), 'not signed out: ' || f)
  from unnest(array['public.my_sign_up()', 'public.finish_sign_up(text, boolean, text)', 'public.leave_sign_up()']) f;
select is((select string_agg(table_schema || '.' || table_name || '.' || column_name, ', ') from information_schema.columns
            where table_schema in ('public', 'private') and column_name ~* 'e_?mail'), null, 'no table of ours keeps an address');

select * from finish();
rollback;
