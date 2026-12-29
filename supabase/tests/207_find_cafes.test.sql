-- Finding cafés and neighbourhoods by name, in a city of thousands (20270121120000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return coalesce(r, '');
end $$;
create function pg_temp.find(p_query text, p_city text, n integer default 0) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.search_cafes(%L, %L)', p_query, p_city))::jsonb
$$;
create function pg_temp.names(p_cafes jsonb) returns text language sql as $$
  select string_agg(c ->> 'name', ', ' order by n) from jsonb_array_elements(p_cafes) with ordinality t(c, n)
$$;
create function pg_temp.places(p_list jsonb) returns text language sql as $$
  select string_agg((h ->> 'name') || ' ' || (h ->> 'cafes'), ', ' order by n) from jsonb_array_elements(p_list) with ordinality t(h, n)
$$;

-- How well a name fits ------------------------------------------------------------------------------------
select is(private.search_match(name, private.search_words(typed)), fits, format('%s for %s', name, typed)) from (values
  ('Fernhouse', 'fernhouse', 0), ('Fern House', 'FERNHOUSE ', 0), ('Fernhouse', 'fern house', 0), ('Café Lune', 'cafe lune', 0), ('Gulberg III', 'gulberg 3', 0),
  ('Fernhouse Roof', 'fern', 1), ('Fern House Roof', 'fernho', 1), ('Gulberg III', 'gulberg', 1), ('Gulberg III', 'gulberg i', 1),
  ('Old Fern Room', 'fern', 2), ('Grove Coffee', 'cof gro', 2), ('Canal View III', 'canal 3', 2),
  ('Grove Coffee', 'rove', null), ('Gulberg II', 'gulberg 3', null), ('Grove Coffee', '%', null), (null, 'grove', null)) v(name, typed, fits);

-- A small city: Gulberg II has 2 cafés, Gulberg III 3, Model Town 2, Cavalry Ground 1 -----------------------
insert into auth.users (id, phone) values (pg_temp.uid(1), '923002070001');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Grove Coffee', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, has_card, name, short_name, location, area, city, status)
select pg_temp.uid(200 + n), case when card then pg_temp.uid(100) end, card, name, short, extensions.st_point(31, 31, 4326)::extensions.geography, a, 'Findville', s::public.cafe_status
  from (values (1, 'Grove Coffee', 'Grove', 'Gulberg II', true, 'live'), (2, 'Juniper', null, 'Gulberg II', false, 'live'), (3, 'Fernhouse', null, 'Gulberg III', false, 'live'),
    (4, 'The Fern Room', null, 'Gulberg III', false, 'live'), (5, 'Fern', null, 'Gulberg III', true, 'live'), (6, 'Fernhouse Garden', null, 'Model Town', true, 'live'),
    (7, 'Gulberg Grill', null, 'Model Town', false, 'live'), (8, 'Lantern', null, 'Cavalry Ground', false, 'live'), (9, 'Fern Draft', null, 'Model Town', false, 'draft')) v(n, name, short, a, card, s);

create temporary table found as select q, pg_temp.find(q, 'Findville') as r from unnest(array['', 'Gulberg', 'gulb', 'Gulberg III', 'gulberg 3', 'fern', 'fernhouse', 'Cantt', 'findv', 'zzz']) q;
select is((select concat_ws(' | ', r ->> 'city', pg_temp.places(r -> 'groups'), pg_temp.places(r -> 'neighbourhoods'), r ->> 'in_area', r ->> 'named_total') from found where q = ''),
  '{"name": "Findville", "cafes": 8} | Gulberg 5 | Gulberg III 3, Gulberg II 2, Model Town 2, Cavalry Ground 1 | 0', 'nothing typed: the city, its groups and its neighbourhoods');
select is((select concat_ws(' | ', pg_temp.places(r -> 'groups'), pg_temp.places(r -> 'neighbourhoods'), r #>> '{in_area,area}', r #>> '{in_area,areas}', r #>> '{in_area,total}', pg_temp.names(r #> '{in_area,cafes}'), pg_temp.names(r -> 'named')) from found where q = 'Gulberg'),
  'Gulberg 5 | Gulberg III 3, Gulberg II 2 | Gulberg | ["Gulberg III", "Gulberg II"] | 5 | Fern, Fernhouse, Grove Coffee, Juniper, The Fern Room | Gulberg Grill',
  'Gulberg is the group with all its cafés, and a café elsewhere by that name');
select is((select r - 'query' from found where q = 'gulb'), (select r - 'query' from found where q = 'Gulberg'), 'half typed already');
select is((select concat_ws(' | ', pg_temp.places(r -> 'groups'), pg_temp.places(r -> 'neighbourhoods'), r #>> '{in_area,area}', r #>> '{in_area,total}', pg_temp.names(r #> '{in_area,cafes}'), pg_temp.names(r -> 'named')) from found where q = 'Gulberg III'),
  'Gulberg III 3 | Gulberg III | 3 | Fern, Fernhouse, The Fern Room', 'Gulberg III is only that');
select is((select r - 'query' from found where q = 'gulberg 3'), (select r - 'query' from found where q = 'Gulberg III'), 'as is Gulberg 3');
select is((select pg_temp.names(r -> 'named') || ' ' || (r ->> 'named_total') from found where q = 'fern'), 'Fern, Fernhouse, Fernhouse Garden, The Fern Room 4',
  'the name itself, names that start with it, the rest; with a card or without, and no draft');
select is((select pg_temp.names(r -> 'named') from found where q = 'fernhouse'), 'Fernhouse, Fernhouse Garden', 'one name');
select is((select concat_ws(' | ', r ->> 'city', r ->> 'groups', r ->> 'neighbourhoods', r ->> 'in_area', r ->> 'named', r ->> 'named_total') from found where q = 'zzz'), '[] | [] | [] | 0', 'nothing at all');
select is((select r ->> 'city' from found where q = 'findv'), '{"name": "Findville", "cafes": 8}', 'the city by name');
select is((select r -> 'in_area' from found where q = 'Cantt'), 'null'::jsonb, 'Cantt is no neighbourhood here');
insert into private.area_groups (city, area, group_name) values ('Findville', 'Cavalry Ground', 'Cantt');
select is((select concat_ws(' | ', pg_temp.places(r -> 'groups'), pg_temp.places(r -> 'neighbourhoods'), r #>> '{in_area,area}', pg_temp.names(r #> '{in_area,cafes}')) from pg_temp.find('Cantt', 'Findville') r),
  'Cavalry Ground 1 | Cavalry Ground | Lantern', 'until the team puts Cavalry Ground in it');
select is((select r -> 'named' -> 0 from found where q = 'fern'), pg_temp.act(0, 'select to_jsonb(e) from public.explore_cafes(''Findville'') e where e.name = ''Fern''')::jsonb, 'a café as the map has it');

-- The best ranked first among equals. Ranks are the exact neighbourhood's and the city's, as before.
insert into public.cafe_scores (cafe_id, reviews, rating, score, rank_in_area, rank_in_city, computed_at)
select pg_temp.uid(200 + n), 9, 4, 4, ra, rc, now() from (values (3, 2, 3), (4, 1, 2), (6, 1, 1)) v(n, ra, rc)
on conflict (cafe_id) do update set reviews = excluded.reviews, rating = excluded.rating, score = excluded.score, rank_in_area = excluded.rank_in_area, rank_in_city = excluded.rank_in_city;
select is((select pg_temp.names(r -> 'named') from pg_temp.find('fern', 'Findville') r), 'Fern, Fernhouse Garden, Fernhouse, The Fern Room', 'by name first, then by rank');
select is((select pg_temp.names(r #> '{in_area,cafes}') from pg_temp.find('gulberg', 'Findville') r), 'The Fern Room, Fernhouse, Fern, Grove Coffee, Juniper', 'and a group''s cafés by rank');

-- A city of 3,000 cafés: 100 with a card, 100,000 visits in the last 30 days, and one group of 300 cafés ------
insert into public.brands (id, name, card_slots, reward_text) select pg_temp.uid(10000 + n), 'Big Brand ' || n, 8, 'A free drink' from generate_series(1, 100) n;
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, card_since, hours)
select pg_temp.uid(20000 + n), case when n <= 100 then pg_temp.uid(10000 + n) end, 'Big Café ' || n * 7919 % 500,
       extensions.st_point(74.2 + (n % 60) * 0.004, 31.4 + (n / 60) * 0.004, 4326)::extensions.geography,
       case n % 30 when 0 then 'Big Town Phase 1' when 1 then 'Big Town Phase 2' when 2 then 'Big Town III' else 'Quarter ' || chr(65 + n % 30) || 'q' end,
       'Bigfind', 'live', n <= 100, case when n <= 100 then now() - interval '200 days' end, '{"mon": [["08:00", "23:00"]]}'
  from generate_series(1, 3000) n;
insert into public.cafe_staff (id, cafe_id, display_name) values (pg_temp.uid(3), pg_temp.uid(20001), 'Barista');
alter table public.visits disable trigger user;
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
select pg_temp.uid(1), pg_temp.uid(20001 + n % 100), pg_temp.uid(3), 1, n, now() - n * interval '25 seconds' from generate_series(1, 100000) n;
alter table public.visits enable trigger user;
analyze public.cafes;
analyze public.visits;

create temporary table big as select pg_temp.find('big town', 'Bigfind') as r;
select is((select concat_ws(' ', r #>> '{in_area,area}', r #>> '{in_area,total}', jsonb_array_length(r #> '{in_area,cafes}')) from big), 'Big Town 300 100', 'a neighbourhood gives its first 100, and says how many there are');
create temporary table there as
  select c ->> 'id' as id, c ->> 'name' as name, n from jsonb_array_elements(pg_temp.act(0, 'select public.explore_map(''Bigfind'')')::jsonb) with ordinality t(c, n)
   where c ->> 'area' in (select jsonb_array_elements_text(r #> '{in_area,areas}') from big);
select is((select count(*) || ' ' || count(distinct id) from there), '300 300', 'every one of them is on the map the phone has, once, by the neighbourhoods in the answer');
select is((select count(*) from big, jsonb_array_elements(r #> '{in_area,cafes}') c join there t on t.id = c ->> 'id'), 100::bigint, 'the first 100 among them');
select is((select count(distinct c ->> 'id') from big, jsonb_array_elements(r #> '{in_area,cafes}') c), 100::bigint, 'and each once');
select is((select concat_ws(' ', jsonb_array_length(r -> 'named'), r ->> 'named_total', r ->> 'in_area') from pg_temp.find('caf', 'Bigfind') r), '50 3000', 'by name at most 50, with how many there are');
select is(pg_temp.find('caf', 'Bigfind'), pg_temp.find('caf', 'Bigfind'), 'the same ones every time');
select is((select string_agg(c ->> 'visits_30_days', ',') from jsonb_array_elements(pg_temp.act(0, 'select public.explore_map(''Bigfind'')')::jsonb) c),
  (select string_agg('1000', ',') from generate_series(1, 100)), 'each café with a card has its 1,000 visits');

-- How long it takes, for the record. Shown when the tests run; nothing depends on it.
do $$
declare
  r record;
  v_from timestamptz;
  v_size integer;
  v_said text := '';
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  for r in select * from (values ('explore_map', 'select public.explore_map(''Bigfind'')::text'), ('explore_map again', 'select public.explore_map(''Bigfind'')::text'),
      ('ranked_cafes', 'select public.ranked_cafes(''Bigfind'')::text'), ('search caf', 'select public.search_cafes(''caf'', ''Bigfind'')::text'),
      ('search caf again', 'select public.search_cafes(''caf'', ''Bigfind'')::text'), ('search big town', 'select public.search_cafes(''big town'', ''Bigfind'')::text'),
      ('search nothing', 'select public.search_cafes(''zzz'', ''Bigfind'')::text'), ('cafe_page', 'select public.cafe_page(pg_temp.uid(20001))::text')) v(name, q)
  loop
    v_from := clock_timestamp();
    execute 'select octet_length((' || r.q || '))' into v_size;
    v_said := v_said || format(' %s %s ms %s kB,', r.name, round(extract(epoch from clock_timestamp() - v_from) * 1000), v_size / 1024);
  end loop;
  perform set_config('role', 'postgres', true);
  raise warning 'with 3,000 cafés and 100,000 visits in 30 days:%', rtrim(v_said, ',');
end $$;

-- TEMPORARY
do $$
declare
  r record;
  q text := (select prosrc from pg_proc where oid = 'public.explore_cafes(text, text, uuid[])'::regprocedure);
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  perform set_config('plan_cache_mode', 'force_generic_plan', true);
  perform set_config('jit', 'off', true);
  execute 'prepare plan_207(text, text, uuid[]) as ' || replace(replace(replace(q, 'p_city', '$1'), 'p_area', '$2'), 'p_ids', '$3');
  for r in execute 'explain (analyze, costs off) execute plan_207(''Bigfind'', null, null)' loop
    raise warning 'PLAN %', r."QUERY PLAN";
  end loop;
end $$;
select * from finish();
rollback;
