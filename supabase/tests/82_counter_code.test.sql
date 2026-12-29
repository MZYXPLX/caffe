-- The counter phone's code: only the café's owner gets one, it works once for ten minutes, the fifth wrong
-- try ends it, and the phone it sets up is the same as before. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '820000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, created_at, raw_app_meta_data) select pg_temp.uid(n), now(), '{"provider": "apple"}' from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Counter Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Counter Café ' || n, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Counter Area', 'Lahore', 'draft'
  from generate_series(1, 2) n;
insert into public.cafe_staff (cafe_id, user_id, display_name, role) values
  (pg_temp.id('c1', 1), pg_temp.uid(1), 'Boss', 'owner'), (pg_temp.id('c1', 1), pg_temp.uid(2), 'Barista', 'barista'), (pg_temp.id('c1', 2), pg_temp.uid(3), 'Boss Two', 'owner');

create temp table made (k text primary key, v jsonb);
create function pg_temp.make(p_k text, n integer, cafe integer) returns text language plpgsql as $$
declare
  r text := pg_temp.act(n, format('select public.make_counter_code(%L)', pg_temp.id('c1', cafe)));
begin
  if r !~ '^\{' then return r; end if;
  insert into made values (p_k, r::jsonb) on conflict (k) do update set v = excluded.v;
  return null;
end $$;
-- As a phone that nobody is signed in on.
create function pg_temp.enter(p_code text) returns jsonb language plpgsql as $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  r := public.use_counter_code(p_code);
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.code(p_k text) returns text language sql as $$ select v ->> 'code' from made where k = p_k $$;
-- The same first part, another secret part.
create function pg_temp.nearly(p_k text) returns text language sql as $$
  select left(c, 3) || translate(substr(c, 4), '23456789ABCDEFGHJKMNPQRSTUVWXYZ', '3456789ABCDEFGHJKMNPQRSTUVWXYZ2') from (select replace(pg_temp.code(p_k), '-', '') as c) t
$$;

select is(pg_temp.make('x', 2, 1) || ' ' || pg_temp.make('x', 3, 1), '42501 42501', 'not a barista, nor another café''s owner');
select is(pg_temp.make('one', 1, 1), null, 'the owner');
select ok(pg_temp.code('one') ~ '^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$' and (v ->> 'expires_at')::timestamptz = now() + interval '10 minutes', 'eight signs, ten minutes') from made where k = 'one';
select ok(not exists (select 1 from private.counter_codes c where c::text ilike '%' || replace(pg_temp.code('one'), '-', '') || '%'), 'the code itself is not kept');
select is(pg_temp.enter(c), '{"status": "wrong_code"}'::jsonb, 'no such code') from unnest(array['ZZZZ-ZZZZ', '', null]) c;

create temp table phone as select pg_temp.enter(lower(pg_temp.code('one'))) as v;
select is(v - 'counter_device_id' - 'counter_secret', '{"status": "ok", "cafe_name": "Counter Café 1"}'::jsonb, 'the counter phone is set up') from phone;
select is(public.counter_staff(v ->> 'counter_secret') ->> 'cafe_name', 'Counter Café 1', 'and its secret works') from phone;
select results_eq($$ select id, cafe_id, created_by from public.counter_devices where cafe_id = pg_temp.id('c1', 1) $$,
  $$ select (v ->> 'counter_device_id')::uuid, pg_temp.id('c1', 1), pg_temp.uid(1) from phone $$, 'one phone, by the owner');
select is(pg_temp.act(1, format('select count(*) from public.counter_devices where cafe_id = %L', pg_temp.id('c1', 1))), '1', 'which the owner sees');
select is(pg_temp.enter(pg_temp.code('one')), '{"status": "wrong_code"}'::jsonb, 'a code works once');

select pg_temp.make('two', 1, 1), pg_temp.make('other', 3, 2);
select is((select string_agg(pg_temp.enter(pg_temp.nearly('two')) ->> 'status', ' ') from generate_series(1, 5)),
  'wrong_code wrong_code wrong_code wrong_code too_many_tries', 'five wrong tries');
select is(pg_temp.enter(pg_temp.code('two')) ->> 'status', 'wrong_code', 'and the right code is dead');
select is(pg_temp.enter(pg_temp.code('other')) ->> 'status', 'ok', 'another café''s is not');

select pg_temp.make('old', 1, 1);
select pg_temp.make('new', 1, 1);
select is(pg_temp.enter(pg_temp.code('old')) ->> 'status', 'wrong_code', 'a new code replaces the last one');
update private.counter_codes set expires_at = now() where cafe_id = pg_temp.id('c1', 1);
select is(pg_temp.enter(pg_temp.code('new')) ->> 'status', 'expired', 'too late');
select pg_temp.make('gone', 1, 1);
update public.cafe_staff set removed_at = now() where user_id = pg_temp.uid(1);
select is(pg_temp.enter(pg_temp.code('gone')) ->> 'status', 'wrong_code', 'nothing from somebody who is no longer an owner');
select is((select count(*) from public.counter_devices where cafe_id = pg_temp.id('c1', 1)), 1::bigint, 'none of those set up a phone');

select ok(not has_function_privilege('anon', 'public.make_counter_code(uuid)', 'execute')
      and not has_function_privilege('anon', 'private.new_counter_device(uuid, uuid)', 'execute')
      and not has_table_privilege('authenticated', 'private.counter_codes', 'select'), 'nothing else is open');

select * from finish();
rollback;
