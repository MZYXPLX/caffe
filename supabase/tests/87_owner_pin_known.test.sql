-- Whether any owner of a café has a PIN (20270118110000): yes or no, for its current owners only. Names and
-- PINs are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '870000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

insert into auth.users (id, created_at, raw_app_meta_data) select pg_temp.id('00', n), now(), '{"provider": "apple"}' from generate_series(1, 5) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Pin Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status)
select pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Pin Café ' || n, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Pin Area', 'Lahore', 'draft'
  from generate_series(1, 2) n;
-- 1 Boss, 2 her co-owner, 3 a barista with an account, 4 the other café's owner, 5 an owner who left.
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, removed_at) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), pg_temp.id('00', 1), 'Boss', 'owner', null),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 1), pg_temp.id('00', 2), 'Partner', 'owner', null),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 1), pg_temp.id('00', 3), 'Barista', 'barista', null),
  (pg_temp.id('f1', 4), pg_temp.id('c1', 2), pg_temp.id('00', 4), 'Boss Two', 'owner', null),
  (pg_temp.id('f1', 5), pg_temp.id('c1', 1), pg_temp.id('00', 5), 'Boss Before', 'owner', now());

create function pg_temp.pin(n integer, p_pin text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
  perform public.set_staff_pin(pg_temp.id('f1', n), p_pin);
end $$;
-- What person n is told about a café, or the error's code. Null is a phone with nobody signed in.
create function pg_temp.asks(n integer, cafe integer) returns text language plpgsql as $$
declare
  v_cafe uuid := pg_temp.id('c1', cafe);
  v_role text := case when n is null then 'anon' else 'authenticated' end;
  v text;
begin
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', pg_temp.id('00', n), 'role', v_role))::text, true);
  perform set_config('role', v_role, true);
  begin
    v := public.owner_has_pin(v_cafe)::text;
  exception when others then
    v := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  return v;
end $$;

select function_returns('public', 'owner_has_pin', array['uuid'], 'boolean', 'yes or no, and nothing about whose it is');

-- A barista's PIN, one of an owner who left and one at another café are no way out of counter mode here.
select pg_temp.pin(3, '3030'), pg_temp.pin(4, '4040'), pg_temp.pin(5, '5050');
select is(pg_temp.asks(1, 1), 'false', 'no current owner of this café has a PIN');
select is(pg_temp.asks(4, 2), 'true', 'the other café''s owner has one');

select is(pg_temp.asks(3, 1), '42501', 'a barista is not told');
select is(pg_temp.asks(4, 1), '42501', 'nor the owner of another café');
select is(pg_temp.asks(5, 1), '42501', 'nor an owner who left');
select is(pg_temp.asks(null, 1), '42501', 'nor a phone with nobody signed in');
select is(pg_temp.asks(1, 9), '42501', 'nor anybody about a café that is not there');

select pg_temp.pin(2, '2020');
select is(pg_temp.asks(1, 1) || ' ' || pg_temp.asks(2, 1), 'true true', 'one owner with a PIN is enough, for each of them');
update public.cafe_staff set role = 'barista' where id = pg_temp.id('f1', 2);
select is(pg_temp.asks(1, 1), 'false', 'and stops counting when they are a barista');

select * from finish();
rollback;
