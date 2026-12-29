-- The score and the ranks: the 5 review edge, the weight halving every 12 months, area and city,
-- ties, cafés that pause or move, the full recompute, and the ranked list. Invented cities, so the
-- seed's cafés play no part.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('16000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c1600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- Customers `a` to `b` each review café c with s stars, `ago` ago.
create function pg_temp.rate(c integer, a integer, b integer, s integer, ago interval default '0')
returns void language sql as $$
  with v as (
    insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
    select pg_temp.uid(n), pg_temp.cafe(c), pg_temp.cafe(c), 1, c, now() - ago from generate_series(a, b) n
    returning id, user_id, cafe_id, created_at
  )
  insert into public.reviews (cafe_id, user_id, visit_id, visited_at, stars, created_at, edited_at)
  select cafe_id, user_id, id, created_at, s, created_at, created_at from v
$$;
-- "reviews score area city" of café c; - where there is none.
create function pg_temp.score(c integer) returns text language sql as $$
  select concat_ws(' ', reviews, coalesce(round(score, 4)::text, '-'),
                   coalesce(rank_in_area::text, '-'), coalesce(rank_in_city::text, '-'))
    from public.cafe_scores where cafe_id = pg_temp.cafe(c)
$$;
create function pg_temp.names(j jsonb) returns text language sql as $$
  select string_agg(x ->> 'name', ',' order by n) from jsonb_array_elements(j -> 'cafes') with ordinality t(x, n)
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '9230016000' || lpad(n::text, 2, '0') from generate_series(1, 20) n;
insert into public.brands (id, name, card_slots, reward_text)
values ('b1600000-0000-4000-8000-000000000001', 'Rank Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), 'b1600000-0000-4000-8000-000000000001', name,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, area, city, st::public.cafe_status
  from (values
    (1, 'One', 'North', 'Rankpur', 'live'), (2, 'Two', 'South', 'Rankpur', 'live'),
    (3, 'Three', 'North', 'Rankpur', 'live'), (4, 'Four', 'North', 'Rankpur', 'live'),
    (5, 'Draft', 'North', 'Rankpur', 'draft'),
    (6, 'Beta', 'East', 'Tiepur', 'live'), (7, 'Alpha', 'East', 'Tiepur', 'live'),
    (8, 'Zeta', 'East', 'Tiepur', 'live')) t(n, name, area, city, st);
-- One staff row per café, with the café's own id to keep the helpers short.
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.cafe(n), pg_temp.cafe(n), 'Barista', 'barista' from generate_series(1, 8) n;

-- ---------------------------------------------------------------------------
-- The formula. All new: m = 4, so One (10 * 4 + 25) / 15 and Two (10 * 4 + 15) / 15.
-- ---------------------------------------------------------------------------
select pg_temp.rate(1, 1, 5, 5);
select pg_temp.rate(2, 1, 5, 3);
select is(pg_temp.score(1), '5 4.3333 1 1', 'five 5s, pulled toward the city average');
select is(pg_temp.score(2), '5 3.6667 1 2', 'five 3s: first in its own area, second in the city');
select is((select rating from public.cafe_scores where cafe_id = pg_temp.cafe(1)), 5.0, 'the average shown is the plain one');

-- A year old counts half: m = (12.5 + 15) / 7.5, One (10m + 12.5) / 12.5, Two (10m + 15) / 15.
update public.reviews set created_at = now() - interval '365 days', edited_at = now() - interval '365 days'
 where cafe_id = pg_temp.cafe(1);
select is(pg_temp.score(1), '5 3.9333 1 1', '12 months old: each review weighs a half');
select is(pg_temp.score(2), '5 3.4444 1 2', 'and the city average moves for everyone');
-- Two years old counts a quarter: m = (6.25 + 15) / 6.25.
update public.reviews set created_at = now() - interval '730 days', edited_at = now() - interval '730 days'
 where cafe_id = pg_temp.cafe(1);
select is(pg_temp.score(1), '5 3.5778 1 1', '24 months old: a quarter');
update public.reviews set edited_at = now() where cafe_id = pg_temp.cafe(1);
select is(pg_temp.score(1), '5 4.3333 1 1', 'an edit counts from the edit, not from when it was first written');

-- ---------------------------------------------------------------------------
-- Ranked from 5 reviews
-- ---------------------------------------------------------------------------
select pg_temp.rate(3, 1, 4, 5);
select is(pg_temp.score(3), '4 - - -', '4 reviews: counted, no score and no rank');
select is((select num_nonnulls(rating, coffee, atmosphere, service) from public.cafe_scores where cafe_id = pg_temp.cafe(3)), 0, '4 reviews: no average of any kind');
select is(public.ranked_cafes('Rankpur', 'North') -> 'cafes' -> 1,
  jsonb_build_object('id', pg_temp.cafe(3), 'name', 'Three', 'area', 'North', 'city', 'Rankpur',
    'rating', null, 'reviews', 4, 'rank', null, 'parts', null), 'the list shows it as new: a count and nothing else');
select throws_ok($$ update public.cafe_scores set rating = 5 where cafe_id = pg_temp.cafe(3) $$, '23514', null, 'the table itself refuses an average from 4');
select pg_temp.rate(3, 5, 5, 5);
select is(split_part(pg_temp.score(3), ' ', 1) || ' ' || right(pg_temp.score(3), 3), '5 2 2', 'the fifth review ranks it, tied with One and after it by name');

-- The parts: an average each from 5 reviews that gave it, shown together.
update public.reviews set coffee = 4, atmosphere = 3 where cafe_id = pg_temp.cafe(1);
update public.reviews set service = 2 where cafe_id = pg_temp.cafe(1) and user_id <> pg_temp.uid(1);
select results_eq($$ select coffee, atmosphere, service from public.cafe_scores where cafe_id = pg_temp.cafe(1) $$,
  $$ values (4.0, 3.0, null::numeric) $$, 'a part that only 4 reviews gave has no average');
select is(public.ranked_cafes('Rankpur') -> 'cafes' -> 0 -> 'parts', 'null'::jsonb, 'and the parts are left out until all three have one');
update public.reviews set service = 2 where cafe_id = pg_temp.cafe(1);
select is((select x -> 'parts' from jsonb_array_elements(public.ranked_cafes('Rankpur') -> 'cafes') x where x ->> 'name' = 'One'),
  '{"coffee": 4.0, "atmosphere": 3.0, "service": 2.0}'::jsonb, 'then they show');

-- ---------------------------------------------------------------------------
-- Ties
-- ---------------------------------------------------------------------------
select pg_temp.rate(6, 1, 5, 4);
select pg_temp.rate(7, 1, 5, 4);
select pg_temp.rate(8, 1, 6, 4);
select is(pg_temp.names(public.ranked_cafes('Tiepur')), 'Zeta,Alpha,Beta', 'the same score: more reviews first, then by name');

-- ---------------------------------------------------------------------------
-- The list
-- ---------------------------------------------------------------------------
select pg_temp.rate(5, 1, 5, 5);
select is(pg_temp.score(5), null, 'a café that is not live has no score');
select is(pg_temp.names(public.ranked_cafes('Rankpur')), 'One,Three,Two,Four', 'the city: ranked, then new');
select is(pg_temp.names(public.ranked_cafes('Rankpur', 'North')), 'One,Three,Four', 'one area');
select is(public.ranked_cafes('Rankpur', 'North') -> 'cafes' -> 1 -> 'rank', '{"area": "North", "in_area": 2, "in_city": 2}'::jsonb, 'a rank: the area, and both places');
select is(public.ranked_cafes('Rankpur', 'North') - 'cafes', '{"area": "North", "city": "Rankpur"}'::jsonb, 'the list says what it ranks');
select is(public.ranked_cafes('Rankpur', 'Nowhere'), null, 'no such area: null');
select is(public.ranked_cafes('Nowhere'), null, 'no such city: null');
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is(pg_temp.names(public.ranked_cafes('Tiepur')), 'Zeta,Alpha,Beta', 'signed out: the list is public, like the cafés');
reset role;
select pg_temp.rate(4, 1, 1, 1);
select is(public.ranked_cafes('Rankpur', 'North') -> 'cafes' -> 2 -> 'reviews', '1'::jsonb, 'a new café shows how many it has');

-- ---------------------------------------------------------------------------
-- Cafés that pause or move
-- ---------------------------------------------------------------------------
update public.cafes set status = 'paused' where id = pg_temp.cafe(1);
select is(pg_temp.score(1), null, 'paused: out of the ranks');
select is(right(pg_temp.score(3), 3), '1 1', 'and the next café moves up');
update public.cafes set status = 'live' where id = pg_temp.cafe(1);
select is(right(pg_temp.score(3), 3), '2 2', 'back again');
update public.cafes set area = 'South' where id = pg_temp.cafe(3);
select is(right(pg_temp.score(3), 3) || ',' || right(pg_temp.score(1), 3) || ',' || right(pg_temp.score(2), 3), '1 2,1 1,2 3', 'a move to another area ranks it there');
update public.cafes set city = 'Tiepur' where id = pg_temp.cafe(3);
select is(right(pg_temp.score(1), 3) || ',' || pg_temp.names(public.ranked_cafes('Tiepur')), '1 1,Three,Alpha,Beta,Zeta', 'a move to another city updates both, its average included');

-- ---------------------------------------------------------------------------
-- The full recompute, and what a review write does
-- ---------------------------------------------------------------------------
create temporary table before_all as
  select cafe_id, reviews, score, rating, rank_in_area, rank_in_city from public.cafe_scores;
delete from public.cafe_scores where cafe_id in (pg_temp.cafe(1), pg_temp.cafe(6));
update public.cafe_scores set score = 1, computed_at = now() - interval '9 days' where cafe_id = pg_temp.cafe(2);
select private.refresh_cafe_scores();
select results_eq($$ select cafe_id, reviews, score, rating, rank_in_area, rank_in_city from public.cafe_scores order by cafe_id $$,
  $$ select * from before_all order by cafe_id $$, 'recomputing everything puts every score back');
select ok((select bool_and(computed_at = now()) from public.cafe_scores), 'and stamps the time');
delete from public.reviews where cafe_id = pg_temp.cafe(1) and user_id = pg_temp.uid(1);
select is(pg_temp.score(1), '4 - - -', 'a deleted review takes a café back under 5: new again');
delete from public.reviews where cafe_id = pg_temp.cafe(1);
select is(pg_temp.score(1), null, 'no reviews left: no row');

-- Rank is never paid for: the score has no input but reviews.
select columns_are('public', 'cafe_scores', array['cafe_id', 'reviews', 'score', 'rating', 'coffee',
  'atmosphere', 'service', 'rank_in_area', 'rank_in_city', 'computed_at'], 'no column can boost a café');

-- The seed's own cafés: Grove has 5 reviews and is ranked, Juniper has 3 and is new.
select is((select concat_ws(' ', g.reviews, g.rating, j.reviews, coalesce(j.rating::text, 'new'))
             from public.cafe_scores g, public.cafe_scores j
            where g.cafe_id = 'c0000000-0000-4000-8000-000000000001'
              and j.cafe_id = 'c0000000-0000-4000-8000-000000000002'), '5 4.2000 3 new', 'seed: one ranked, one new');

select * from finish();
rollback;
