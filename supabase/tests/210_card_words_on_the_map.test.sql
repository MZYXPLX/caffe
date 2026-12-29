-- What a café's punch card gives, in the café's own words, on the map, in search and on its page (20270122100000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('21000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns jsonb language plpgsql as $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  execute q into r;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- Each café's words, by name, from a list of rows.
create function pg_temp.words(p_rows jsonb) returns text language sql as $$
  select string_agg((c ->> 'name') || ': ' || coalesce(c ->> 'reward_text', 'none'), ', ' order by c ->> 'name') from jsonb_array_elements(p_rows) c
$$;

-- Ash has a card, Birch had one until it was taken away and keeps its brand, Cedar never had one.
insert into auth.users (id, phone) values (pg_temp.uid(1), '923002100001');
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.uid(101), 'Ash', 6, '6 punches = 1 free drink'),
  (pg_temp.uid(102), 'Birch', 8, '8 punches = 1 pastry');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, card_since)
select pg_temp.uid(200 + n), case when n < 3 then pg_temp.uid(100 + n) end, (array['Ash Café', 'Birch Café', 'Cedar Café'])[n],
       extensions.st_point(31, 31, 4326)::extensions.geography, 'Wordsgate', 'Wordsville', 'live', n = 1,
       case when n < 3 then now() - interval '90 days' end
  from generate_series(1, 3) n;

select is(pg_temp.words(pg_temp.act(n, 'select public.explore_map(''Wordsville'')')), 'Ash Café: 6 punches = 1 free drink, Birch Café: none, Cedar Café: none',
  'the map has the words of a café with a card, and none without one: person ' || n) from generate_series(0, 1) n;
select ok(pg_temp.act(0, 'select public.explore_map(''Wordsville'')') #> '{2}' ? 'reward_text', 'the field is there where there are no words');
select is(pg_temp.words(pg_temp.act(0, 'select public.search_cafes(''Ash'', ''Wordsville'')') -> 'named'), 'Ash Café: 6 punches = 1 free drink', 'search has them');
select is(pg_temp.act(0, format('select public.cafe_page(%L)', pg_temp.uid(201))) #>> '{cafe,reward_text}', '6 punches = 1 free drink', 'and the page, in the café''s row');

-- The words are the café's: when it changes them the map does.
update public.brands set reward_text = '6 punches = 1 cookie' where id = pg_temp.uid(101);
select is(pg_temp.act(0, 'select public.explore_map(''Wordsville'')') #>> '{0,reward_text}', '6 punches = 1 cookie', 'they change with the café''s own');

-- An app that was installed before: the same call, and everything it reads is still there.
select set_eq('select k from jsonb_object_keys((select to_jsonb(e) from public.explore_cafes(''Wordsville'') e limit 1)) k',
  array['id', 'name', 'short_name', 'brand_id', 'brand_name', 'area', 'city', 'lat', 'lon', 'building', 'paint', 'hours', 'slots', 'punches', 'reward_ready',
        'check_ins_last_hour', 'popular_place', 'cafes_in_area', 'is_popular', 'days_since_joined', 'is_new', 'rating', 'reviews', 'rank_in_area',
        'rank_in_city', 'events', 'has_card', 'hours_confirmed', 'visits_30_days', 'reward_text'], 'one field more, none gone');
select is((select count(*) from public.explore_cafes(p_city => 'Wordsville', p_area => 'Wordsgate')), 3::bigint, 'the old call works');
select ok(has_function_privilege(r, 'public.explore_cafes(text, text, uuid[])', 'execute'), r || ' can still ask') from unnest(array['anon', 'authenticated']) r;

select * from finish();
rollback;
