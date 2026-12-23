-- The hidden test login never reaches the team's tools, and runs a café or a community only on the test
-- database, whoever hands it the role. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '850000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, email, created_at, raw_app_meta_data) values
  (pg_temp.uid(1), 'review-85@example.test', now(), '{"provider": "email"}'),
  (pg_temp.uid(2), 'person-85@example.test', now(), '{"provider": "google"}');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Review Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status)
select pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Review Café ' || n, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Review Area', 'Lahore', 'live' from generate_series(1, 2) n;
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.id('a1', 1), 'Review Readers', 'review-readers', 'Book circle', 'Books', 'Review Area', 'Every Thursday');
insert into public.cafe_staff (id, cafe_id, display_name) values (pg_temp.id('f1', 1), pg_temp.id('c1', 2), 'Only A PIN');

create function pg_temp.try(q text) returns text language plpgsql as $$
declare
  v_state text;
  v_detail text;
begin
  execute q;
  return 'ok';
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
  return btrim(v_state || ' ' || v_detail);
end $$;
create function pg_temp.owner(n integer) returns text language sql as $$
  select pg_temp.try(format('insert into public.cafe_staff (cafe_id, user_id, display_name, role) values (%L, %L, ''Owner %s'', ''owner'')', pg_temp.id('c1', 1), pg_temp.uid(n), n))
$$;
create function pg_temp.organiser(n integer) returns text language sql as $$
  select pg_temp.try(format('insert into public.community_roles (community_id, user_id, role, display_name) values (%L, %L, ''organiser'', ''Org %s'')', pg_temp.id('a1', 1), pg_temp.uid(n), n))
$$;
create function pg_temp.member(n integer) returns text language sql as $$
  select pg_temp.try(format('insert into public.admins (user_id) values (%L)', pg_temp.uid(n)))
$$;

select ok(private.is_test_login(pg_temp.uid(1)) and not private.is_test_login(pg_temp.uid(2)), 'which is which');
select is(pg_temp.act(1, 'select public.my_sign_up()')::jsonb -> 'test_login', 'true', 'the app is told');

update private.sign_in_settings set test_logins = 'none';
select is(pg_temp.owner(1) || ', ' || pg_temp.organiser(1) || ', ' || pg_temp.member(1), 'CF101 test_login, CF101 test_login, CF101 test_login', 'none: no role');
update private.sign_in_settings set test_logins = 'customer';
select is(pg_temp.owner(1) || ', ' || pg_temp.organiser(1) || ', ' || pg_temp.member(1), 'CF101 test_login, CF101 test_login, CF101 test_login', 'the review database: no role');
select is(pg_temp.try(format('update public.cafe_staff set user_id = %L where id = %L', pg_temp.uid(1), pg_temp.id('f1', 1))), 'CF101 test_login', 'nor an entry that is there');
select is(pg_temp.act(1, format('select public.use_role_link(%L)', private.new_role_link('owner', 'By Link', pg_temp.id('c1', 1)) ->> 'code')), 'CF101 test_login', 'nor by a link');
select is((select count(*) from private.role_links where cafe_id = pg_temp.id('c1', 1) and used_at is not null), 0::bigint, 'which stays open');

update private.sign_in_settings set test_logins = 'staff';
select is(pg_temp.owner(1) || ', ' || pg_temp.organiser(1), 'ok, ok', 'the test database: an owner and an organiser');
select is(pg_temp.member(1) || ', ' || pg_temp.act(1, format('select public.use_role_link(%L)', private.new_role_link('team', 'By Link') ->> 'code')),
  'CF101 test_login, CF101 test_login', 'never the team, whatever the switch says');
update private.sign_in_settings set test_logins = 'none';
select is(pg_temp.owner(2) || ', ' || pg_temp.organiser(2) || ', ' || pg_temp.member(2), 'ok, ok, ok', 'nobody else is held back');
select is(pg_temp.try(format('insert into public.cafe_staff (cafe_id, display_name) values (%L, ''No Account'')', pg_temp.id('c1', 1))), 'ok', 'nor a barista without an account');

select * from finish();
rollback;
