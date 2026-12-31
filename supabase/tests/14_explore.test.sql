-- Explore, search and the café page: the café's look, what the map says to each person, the
-- counts over everyone's visits, and events tonight and this week.
begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

-- Helpers -------------------------------------------------------------------
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('14000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n int) returns uuid language sql immutable as $$
  select ('c1400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.event(n int) returns uuid language sql immutable as $$
  select ('e1400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

create function pg_temp.login(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

create function pg_temp.rows_changed(sql text) returns int language plpgsql as $$
declare n int;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end $$;

-- The names in a list of cafés, in its order.
create function pg_temp.names(cafes jsonb) returns text language sql as $$
  select string_agg(c ->> 'name', ', ' order by n) from jsonb_array_elements(cafes) with ordinality t(c, n)
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- 1 has a card and a reward at the chain, 2 a card elsewhere and only used-up rewards, 3 is an admin.
insert into auth.users (id, phone)
select pg_temp.uid(n), '92300140000' || n from generate_series(1, 3) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.admins (user_id) values (pg_temp.uid(3));

insert into public.brands (id, name, card_slots, reward_text) values
  ('b1400000-0000-4000-8000-000000000001', 'Chain', 8, '8 punches = 1 free drink'),
  ('b1400000-0000-4000-8000-000000000002', 'Other', 6, '6 punches = 1 free drink');

-- A city of its own. Canal View III has 10 live cafés (1 to 10) and a draft (11); Old Café Road has
-- 9 live (21 to 29) and one paused (30). Cafés 1, 2 and 21 are the chain's.
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n),
       case when n in (1, 2, 21) then 'b1400000-0000-4000-8000-000000000001'::uuid
            else 'b1400000-0000-4000-8000-000000000002'::uuid end,
       'Place ' || lpad(n::text, 2, '0'),
       extensions.st_point(74.25, 31.5, 4326)::extensions.geography,
       case when n <= 11 then 'Canal View III' else 'Old Café Road' end, 'Testpur',
       case n when 11 then 'draft' when 30 then 'paused' else 'live' end::public.cafe_status
  from generate_series(1, 30) n where n <= 11 or n >= 21;

-- Defaults and limits -----------------------------------------------------------
select is((select format('%s %s %s', building, paint, coalesce(look_changed_at::text, 'never'))
             from public.cafes where id = pg_temp.cafe(1)),
  'cornerShop brick never', 'a café added without a look gets the default one');
select throws_ok(format('update public.cafes set building = %L where id = %L', 'tower', pg_temp.cafe(1)),
  '22P02', null, 'an unknown building is refused');
select throws_ok(format('update public.cafes set paint = %L where id = %L', 'pink', pg_temp.cafe(1)),
  '22P02', null, 'an unknown paint is refused');
select throws_ok(format('update public.cafes set building = null where id = %L', pg_temp.cafe(1)),
  '23502', null, 'a café always has a building');
select throws_ok(format('update public.cafes set paint = null where id = %L', pg_temp.cafe(1)),
  '23502', null, 'a café always has a paint');
select throws_ok(format('update public.cafes set phone = %L where id = %L', '0300 1234567', pg_temp.cafe(1)),
  '23514', null, 'a phone number is kept as +92');
select is(enum_range(null::public.cafe_building)::text,
  '{cornerShop,kiosk,cottage,pavementCafe,gardenCafe,roofTerrace,roundCafe,coffeeVan}', 'eight buildings');
select is(enum_range(null::public.cafe_paint)::text,
  '{brick,mustard,olive,bottle,denim,cream}', 'six paints');

update public.cafes set name = 'Grove Café', short_name = 'Leafy', description = 'Quiet upstairs.',
  phone = '+923000000001', address = 'Example address' where id = pg_temp.cafe(1);
select is((select look_changed_at from public.cafes where id = pg_temp.cafe(1)), null,
  'changing something else is not a change of look');
update public.cafes set building = 'kiosk', paint = 'denim' where id = pg_temp.cafe(1);
select is((select look_changed_at from public.cafes where id = pg_temp.cafe(1)), now(),
  'a change of look is dated');

select is((select live_at from public.cafes where id = pg_temp.cafe(11)), null, 'a draft has not joined');
update public.cafes set created_at = now() - interval '90 days' where id = pg_temp.cafe(11);
update public.cafes set status = 'live' where id = pg_temp.cafe(11);
select is((select live_at from public.cafes where id = pg_temp.cafe(11)), now(),
  'a draft joins the day it goes live, not the day it was added');
update public.cafes set status = 'draft', live_at = null where id = pg_temp.cafe(11);

update public.cafes set live_at = now() - interval '29 days 23 hours', card_since = now() - interval '29 days 23 hours' where id = pg_temp.cafe(1);
update public.cafes set live_at = now() - interval '30 days', card_since = now() - interval '30 days' where id = pg_temp.cafe(2);
update public.cafes set live_at = now() - interval '20 days', card_since = now() - interval '20 days' where id in (pg_temp.cafe(4), pg_temp.cafe(7), pg_temp.cafe(21));

-- Cards, rewards, visits, events ---------------------------------------------------
insert into public.cards (user_id, brand_id, punches) values
  (pg_temp.uid(1), 'b1400000-0000-4000-8000-000000000001', 4),
  (pg_temp.uid(2), 'b1400000-0000-4000-8000-000000000002', 2);
insert into public.cafe_staff (id, cafe_id, display_name) values
  ('f1400000-0000-4000-8000-000000000001', pg_temp.cafe(1), 'Barista');
insert into public.rewards (user_id, brand_id, cafe_id, reward_text, created_at, expires_at, voided_at,
    redeemed_at, redeemed_cafe_id, redeemed_staff_id)
select pg_temp.uid(v.u), 'b1400000-0000-4000-8000-000000000001', pg_temp.cafe(1), 'A free drink',
       now() - interval '100 days', now() + v.left_days * interval '1 day', v.voided, v.redeemed,
       case when v.redeemed is not null then pg_temp.cafe(1) end,
       case when v.redeemed is not null then 'f1400000-0000-4000-8000-000000000001'::uuid end
  from (values (1, 5, null::timestamptz, null::timestamptz), (2, -10, null, null),
               (2, 5, now(), null), (2, 5, null, now())) v(u, left_days, voided, redeemed);

create sequence pg_temp.windows;
create function pg_temp.visits(p_cafe int, p_count int, p_at timestamptz, p_undone boolean default false)
returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at, undone_at, undone_staff_id)
  select pg_temp.uid(2), pg_temp.cafe(p_cafe), 'f1400000-0000-4000-8000-000000000001', 1,
         nextval('pg_temp.windows'), p_at,
         case when p_undone then p_at end,
         case when p_undone then 'f1400000-0000-4000-8000-000000000001'::uuid end
    from generate_series(1, p_count)
$$;
create function pg_temp.last_month() returns timestamptz language sql stable as $$
  select date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi' - interval '1 day'
$$;
select pg_temp.visits(1, 10, now());
select pg_temp.visits(1, 5, now() - interval '61 minutes');
select pg_temp.visits(2, 5, now());
select pg_temp.visits(2, 20, now(), true);
select pg_temp.visits(3, 3, now());
select pg_temp.visits(4, 3, now());
select pg_temp.visits(5, 1, now());
select pg_temp.visits(5, 30, pg_temp.last_month());
select pg_temp.visits(6, 30, pg_temp.last_month());
select pg_temp.visits(11, 40, now());
select pg_temp.visits(21, 9, now());
-- What was yesterday. 3 has its card since today, 7 has one too few.
select pg_temp.visits(c, n, now() - interval '1 day') from (values (1, 14), (2, 12), (3, 30), (4, 11), (7, 9), (11, 40), (21, 10)) v(c, n);
select pg_temp.visits(4, 20, now() - interval '1 day', true);

insert into public.communities (id, name, slug, kind, tag, area, often, mark) values
  ('a1400000-0000-4000-8000-000000000001', 'Test Readers', 'test-readers-14', 'Book circle', 'Books',
   'Canal View III', 'Every Thursday', 'marks/readers.png');

create function pg_temp.today() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.event(v.n), 'a1400000-0000-4000-8000-000000000001', pg_temp.cafe(v.cafe), 'Evening',
       v.starts, v.ends, 10, v.status::public.event_status
  from (values
    (1, 1, now(), now() + interval '2 hours', 'confirmed'),
    (2, 1, now() - interval '3 hours', now() - interval '1 hour', 'confirmed'),
    (3, 1, pg_temp.today() + interval '6 days 19 hours', pg_temp.today() + interval '6 days 21 hours', 'confirmed'),
    (4, 1, pg_temp.today() + interval '7 days', pg_temp.today() + interval '7 days 2 hours', 'confirmed'),
    (5, 1, pg_temp.today() + interval '2 days', pg_temp.today() + interval '2 days 2 hours', 'requested'),
    (6, 1, pg_temp.today() + interval '2 days', pg_temp.today() + interval '2 days 2 hours', 'cancelled'),
    (7, 1, pg_temp.today() + interval '2 days', pg_temp.today() + interval '2 days 2 hours', 'declined'),
    (8, 1, pg_temp.today() + interval '2 days', pg_temp.today() + interval '2 days 2 hours', 'lapsed'),
    (9, 2, pg_temp.today() - interval '1 hour', now() + interval '1 hour', 'confirmed')
  ) v(n, cafe, starts, ends, status);
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.event(1), pg_temp.uid(1), 'going'), (pg_temp.event(1), pg_temp.uid(2), 'going'),
  (pg_temp.event(1), pg_temp.uid(3), 'cancelled');

-- The map, as customer 1 ----------------------------------------------------------
select pg_temp.login(1);
create temp table one as select * from public.explore_cafes('Testpur');

select is((select count(*) from one), 19::bigint, 'every live café is on the map, and no draft or paused one');
select is((select count(*) from public.explore_cafes('Testpur', 'Old Café Road')), 9::bigint, 'one area alone');
select is((select count(*) from public.explore_cafes('Nowhere')), 0::bigint, 'a city without cafés has none');
select ok((select count(*) > 0 and bool_and(city = 'Lahore') from public.explore_cafes()), 'Lahore unless asked');
select is((select format('%s|%s|%s|%s|%s|%s|%s|%s', name, short_name, brand_name, building, paint, slots, lat, lon)
             from one where id = pg_temp.cafe(1)),
  'Grove Café|Leafy|Chain|kiosk|denim|8|31.5|74.25', 'what the café is');
select is((select short_name from one where id = pg_temp.cafe(3)), 'Place 03', 'no short name: its full name');
select is((select string_agg(name || ' ' || punches, ', ' order by name) from one where punches is not null),
  'Grove Café 4, Place 02 4, Place 21 4', 'your card shows at every café of the brand, and only yours');
select is((select string_agg(name, ', ' order by name) from one where reward_ready),
  'Grove Café, Place 02, Place 21', 'your reward shows at every café of the brand');

select results_eq(
  $$select name, check_ins_last_hour from one where check_ins_last_hour > 0 order by name$$,
  $$values ('Grove Café', 10)$$,
  'ten in the last hour, leaving out older and undone ones; of fewer nothing is said');
select results_eq(
  $$select name, popular_place from one where popular_place is not null order by area, popular_place$$,
  $$values ('Grove Café', 1), ('Place 02', 2), ('Place 04', 3), ('Place 21', 1)$$,
  'places by visits up to yesterday, from ten on: none from before the café had its card, and not a draft café''s');
select is((select string_agg(name, ', ' order by name) from one where is_popular),
  'Grove Café, Place 02, Place 04', 'popular is the top three, and only in an area with 10 cafés');
select results_eq('select distinct area, cafes_in_area from one order by area',
  $$values ('Canal View III', 10), ('Old Café Road', 9)$$, 'live cafés in each area');
select is((select popular_place from public.explore_cafes('Testpur', 'Canal View III') where name = 'Place 02'), 2,
  'asking for one area gives the same places');

select results_eq(
  $$select days_since_joined, is_new from one where name in ('Grove Café', 'Place 02', 'Place 03') order by name$$,
  $$values (29, true), (30, false), (0, true)$$, 'new for the first 30 days');
select ok((select bool_and(rating is null and reviews = 0 and rank_in_area is null and rank_in_city is null) from one),
  'nothing is rated or ranked yet');

-- Events ---------------------------------------------------------------------------
select is((select string_agg(format('%s:%s', right(e ->> 'id', 1), e ->> 'day'), ' ' order by n)
             from one, jsonb_array_elements(events) with ordinality t(e, n) where one.id = pg_temp.cafe(1)),
  '1:0 3:6', 'tonight and this week, confirmed and not over, soonest first');
select is((select events -> 0 ->> 'day' from one where id = pg_temp.cafe(2)), '0',
  'an event from last night that is still on is today''s');
select is((select events -> 0 -> 'community' from one where id = pg_temp.cafe(1)),
  '{"id": "a1400000-0000-4000-8000-000000000001", "name": "Test Readers", "kind": "Book circle", "mark": "marks/readers.png"}'::jsonb,
  'an event names its community and its mark');
select is((select format('%s of %s', events -> 0 ->> 'going', events -> 0 ->> 'capacity')
             from one where id = pg_temp.cafe(1)), '2 of 10', 'how many are going');
select is((select events from one where id = pg_temp.cafe(3)), '[]'::jsonb, 'a café without events has an empty list');

-- The café page ----------------------------------------------------------------------
select is(public.cafe_page(pg_temp.cafe(1)) -> 'cafe', (select to_jsonb(one) from one where id = pg_temp.cafe(1)),
  'the page says what the map says');
select is(public.cafe_page(pg_temp.cafe(1)) -> 'details',
  '{"description": "Quiet upstairs.", "address": "Example address", "phone": "+923000000001", "photos": [],
    "reward_text": "8 punches = 1 free drink"}'::jsonb, 'and what only the page shows');
select is(public.cafe_page(pg_temp.cafe(11)), null, 'a draft café has no page');
select is(public.cafe_page(pg_temp.uid(1)), null, 'nor has an unknown one');

-- Search -----------------------------------------------------------------------------
create temp table found as
  select q, public.search_cafes(q, 'Testpur') as r
    from unnest(array['', 'canal 3', 'CAFE', 'leafy', 'place 2', 'testp', 'anal', '%']) q;

select is((select r - 'query' from found where q = ''),
  '{"city": {"name": "Testpur", "cafes": 19}, "in_area": null, "named": [],
    "neighbourhoods": [{"name": "Canal View III", "cafes": 10}, {"name": "Old Café Road", "cafes": 9}], "groups": [], "named_total": 0}'::jsonb,
  'an empty search lists the city and every neighbourhood, the most cafés first');
select is((select r - 'in_area' from found where q = 'canal 3'),
  '{"query": "canal 3", "city": null, "named": [], "neighbourhoods": [{"name": "Canal View III", "cafes": 10}], "groups": [], "named_total": 0}'::jsonb,
  'an area by its words, with III as 3');
select is((select format('%s %s', r #>> '{in_area,area}', jsonb_array_length(r #> '{in_area,cafes}'))
             from found where q = 'canal 3'), 'Canal View III 10', 'with every café in it');
select is((select format('%s: %s', r #>> '{in_area,area}', pg_temp.names(r -> 'named')) from found where q = 'CAFE'),
  'Old Café Road: Grove Café', 'case and accents do not matter, and cafés elsewhere are named too');
select is((select r -> 'named' from found where q = 'leafy'),
  (select jsonb_build_array(to_jsonb(one)) from one where id = pg_temp.cafe(1)),
  'a café by its short name, as the map has it');
select is((select pg_temp.names(r -> 'named') from found where q = 'place 2'),
  'Place 21, Place 22, Place 23, Place 24, Place 25, Place 26, Place 27, Place 28, Place 29',
  'every word has to match, and a paused café is not found');
select is((select r -> 'city' from found where q = 'testp'), '{"name": "Testpur", "cafes": 19}'::jsonb, 'the city by name');
select is((select r - 'query' from found where q = 'anal'),
  '{"city": null, "in_area": null, "named": [], "neighbourhoods": [], "groups": [], "named_total": 0}'::jsonb, 'the middle of a word finds nothing');
select is((select r -> 'neighbourhoods' from found where q = '%'),
  (select r -> 'neighbourhoods' from found where q = ''), 'a search without letters or figures is an empty one');

-- The look is the team's to change ----------------------------------------------------
select is(pg_temp.rows_changed(format('update public.cafes set paint = %L where id = %L', 'olive', pg_temp.cafe(1))),
  0, 'a customer cannot repaint a café');
select throws_ok($$select private.search_words('x')$$, '42501', null, 'the matching helpers are private');

-- Customer 2 -----------------------------------------------------------------------------
select pg_temp.login(2);
select is((select string_agg(distinct brand_name || ' ' || punches, ', ') from public.explore_cafes('Testpur')
            where punches is not null), 'Other 2', 'another person sees their own card');
select is((select count(*) from public.explore_cafes('Testpur') where reward_ready), 0::bigint,
  'an expired, voided or redeemed reward is not ready, and nobody sees another person''s');

select pg_temp.login(3);
select is(pg_temp.rows_changed(format('update public.cafes set paint = %L where id = %L', 'olive', pg_temp.cafe(1))),
  1, 'the team can repaint a café');

-- Signed out ------------------------------------------------------------------------------
select pg_temp.login_anon();
select results_eq(
  $$select count(*), count(punches), bool_or(reward_ready), max(jsonb_array_length(events)), max(check_ins_last_hour)
      from public.explore_cafes('Testpur')$$,
  $$values (19::bigint, 0::bigint, false, 0, 10)$$,
  'signed out: the cafés and their counts, no card, no reward, no events');
select is(public.cafe_page(pg_temp.cafe(1)) #>> '{cafe,name}', 'Grove Café', 'signed out: the café page opens');
select is(pg_temp.names(public.search_cafes('leafy', 'Testpur') -> 'named'), 'Grove Café', 'signed out: search works');

select * from finish();
rollback;
