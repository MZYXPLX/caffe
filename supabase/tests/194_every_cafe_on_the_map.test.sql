-- A city of 3,000 cafés, most of them without a card: explore_map gives all of them, always in the same order.
-- The answer is one value, so the 1,000 rows PostgREST stops at do not apply (20270119110000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('19400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
insert into auth.users (id, phone) values (pg_temp.uid(1), '923001940001');
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
values (pg_temp.uid(1), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), now(), false);
insert into public.brands (id, name, card_slots, reward_text)
select pg_temp.uid(10000 + n), 'Big Brand ' || n, 8, '8 punches = 1 free drink' from generate_series(1, 60) n;
-- 60 with a card, 30 neighbourhoods, and only 500 different names, so that the id has to decide.
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, hours)
select pg_temp.uid(20000 + n), case when n <= 60 then pg_temp.uid(10000 + n) end, 'Big Café ' || n * 7919 % 500,
       extensions.st_point(74.2 + (n % 60) * 0.004, 31.4 + (n / 60) * 0.004, 4326)::extensions.geography,
       'Big Area ' || n % 30, 'Bigville', 'live', n <= 60,
       case when n % 3 = 0 then '{}' else '{"mon": [["08:00", "23:00"]], "fri": [["08:00", "23:00"]]}' end::jsonb
  from generate_series(1, 3000) n;
insert into public.cafe_staff (id, cafe_id, display_name) values (pg_temp.uid(3), pg_temp.uid(20001), 'Barista');
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
select pg_temp.uid(1), pg_temp.uid(20001 + n % 60), pg_temp.uid(3), 1, n, now() - n * interval '1 minute' from generate_series(1, 3000) n;
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(4), 'Big Readers', 'big-readers-194', 'Book circle', 'Books', 'Big Area 1', 'Every day');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.uid(30000 + n), pg_temp.uid(4), pg_temp.uid(20000 + n), 'Evening', now() + interval '1 day', now() + interval '26 hours', 20, 'confirmed'
  from generate_series(1, 60) n;
analyze public.cafes;
analyze public.visits;
analyze public.events;

select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
select set_config('role', 'authenticated', true);
create temporary table map as select public.explore_map('Bigville') as cafes;
create temporary table shown as select c ->> 'id' as id, c ->> 'name' as name, c, n from map, json_array_elements(cafes) with ordinality t(c, n);
select is((select count(distinct id) from shown), 3000::bigint, 'every café comes through, once');
select is((select string_agg(id, ',' order by n) from shown), (select string_agg(id::text, ',' order by name, id) from public.cafes where city = 'Bigville'),
  'by name, and by id among those with the same name');
select is(md5(public.explore_map('Bigville')::text), (select md5(cafes::text) from map), 'the same again the next time');
select is((select format('%s %s %s', count(*) filter (where (c ->> 'has_card')::boolean), count(*) filter (where not (c ->> 'hours_confirmed')::boolean),
    count(*) filter (where json_array_length(c -> 'events') = 1)) from shown), '60 1000 60', 'cards, hours and events with the right cafés');
select is((select string_agg(to_json(e)::text, '' order by e.name, e.id) from public.explore_cafes('Bigville', 'Big Area 7') e),
  (select string_agg(c::text, '' order by n) from json_array_elements(public.explore_map('Bigville', 'Big Area 7')) with ordinality t(c, n)),
  'one neighbourhood, field by field as explore_cafes gives it');

-- How long the big answers take, for the record. Shown when the tests run; nothing depends on it.
do $$
declare
  r record;
  v_from timestamptz;
  v_size integer;
  v_said text := '';
begin
  for r in select * from (values ('explore_map', 'select public.explore_map(''Bigville'')::text'), ('ranked_cafes', 'select public.ranked_cafes(''Bigville'')::text'),
      ('search_cafes', 'select public.search_cafes(''caf'', ''Bigville'')::text'), ('cafe_page', 'select public.cafe_page(pg_temp.uid(20001))::text')) v(name, q)
  loop
    v_from := clock_timestamp();
    execute 'select octet_length((' || r.q || '))' into v_size;
    v_said := v_said || format(' %s %s ms %s kB,', r.name, round(extract(epoch from clock_timestamp() - v_from) * 1000), v_size / 1024);
  end loop;
  raise warning 'with 3,000 cafés:%', rtrim(v_said, ',');
end $$;

select set_config('request.jwt.claims', '{"role": "anon"}', true);
select set_config('role', 'anon', true);
select is(json_array_length(public.explore_map('Bigville')), 3000, 'signed out too');
select is(json_array_length(public.explore_map('Bigville', 'Big Area 7')), 100, 'and by neighbourhood');
select is(public.explore_map('Nowhere')::text, '[]', 'a city without cafés is an empty list');
select set_config('role', 'postgres', true);

select * from finish();
rollback;
