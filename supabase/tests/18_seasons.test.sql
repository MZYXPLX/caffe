-- Closing a season, frozen results, past seasons (11.5) and the result that opens once (11.6).
begin;
create extension if not exists pgtap with schema extensions;
select plan(50);
-- The leaderboard is hidden and its board is closed (20270124110000). Opened here, so that the kept code stays tested.
grant execute on function public.season_board(text, text) to authenticated;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('18000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- The first moment of the month `back` months ago, in Lahore; and that month as "2026-12".
create function pg_temp.starts(back integer) returns timestamptz language sql as $$
  select (date_trunc('month', now() at time zone 'Asia/Karachi') - make_interval(months => back))
         at time zone 'Asia/Karachi'
$$;
create function pg_temp.month(back integer) returns text language sql as $$
  select to_char(pg_temp.starts(back) at time zone 'Asia/Karachi', 'YYYY-MM')
$$;
create function pg_temp.sid(back integer) returns uuid language sql as $$
  select id from public.seasons where city = 'Closeton' and starts_at = pg_temp.starts(back)
$$;
create function pg_temp.past(n integer) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.login(n);
  r := public.my_past_seasons('Closeton');
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.to_open(n integer) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.login(n);
  r := public.season_result_to_open('Closeton');
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.names(l jsonb) returns text language sql as $$
  select string_agg((p.v ->> 'rank') || ' ' || coalesce(p.v ->> 'name', case when (p.v ->> 'hidden')::boolean then 'hidden' end), ', ' order by p.o)
    from jsonb_array_elements(l) with ordinality p(v, o)
$$;
-- "person rank xp" of every result of a season.
create function pg_temp.results(back integer) returns text language sql as $$
  select string_agg(concat_ws(' ', right(r.user_id::text, 1), r.rank, r.xp),
                    ', ' order by r.xp desc, r.rank, r.user_id)
    from public.season_results r where r.season_id = pg_temp.sid(back)
$$;

-- Invented people. Closeton has seasons four, two and one months ago. 3 is hidden.
insert into auth.users (id, phone)
select pg_temp.uid(n), '92300180000' || n from generate_series(1, 7) n;
update public.users u set display_name = 'Person ' || n
  from generate_series(1, 7) n where u.id = pg_temp.uid(n);
update public.users set hidden_from_boards = true where id = pg_temp.uid(3);
select private.season_for('Closeton', pg_temp.starts(b)) from (values (4), (2), (1)) t(b);
insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), pg_temp.sid(b), xp, pg_temp.starts(b) + at
  from (values
    (4, 1, 40, interval '1 day'), (4, 2, 90, interval '1 day'),
    (2, 1, 50, interval '1 day'), (2, 2, 60, interval '1 day'), (2, 4, 30, interval '1 day'),
    -- Last month: 2 and 4 tie on 80 and 4 was first; 3 is hidden between them and 1.
    (1, 1, 100, interval '1 day'), (1, 3, 90, interval '1 day'), (1, 4, 80, interval '2 days'),
    (1, 2, 80, interval '3 days'), (1, 5, 20, interval '1 day')
  ) t(b, n, xp, at);

-- What person 1 did last month: two cafés in Closeton, three visits, one of them undone, one event.
insert into public.brands (id, name, card_slots, reward_text) values
  ('b1800000-0000-4000-8000-000000000001', 'Season Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, ('c1800000-0000-4000-8000-00000000000' || n)::uuid, 'b1800000-0000-4000-8000-000000000001', 'Season Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', c, 'live'
  from (values (1, 'Closeton'), (2, 'Closeton'), (3, 'Closeton'), (4, 'Newton')) t(n, c);
insert into public.cafe_staff (id, cafe_id, display_name, role) values
  ('f1800000-0000-4000-8000-000000000001', 'c1800000-0000-4000-8000-000000000001', 'Bilal', 'barista');
insert into public.visits (id, user_id, cafe_id, staff_id, drinks, code_window, created_at, undone_at, undone_staff_id)
select ('a1800000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.uid(1), ('c1800000-0000-4000-8000-00000000000' || c)::uuid,
       'f1800000-0000-4000-8000-000000000001', 1, n, t.at,
       case when undone then t.at end, case when undone then 'f1800000-0000-4000-8000-000000000001'::uuid end
  from (values
    (1, 1, pg_temp.starts(1), false), (2, 1, pg_temp.starts(1) + interval '1 day', false),
    (3, 2, pg_temp.starts(0) - interval '1 second', false), (4, 3, pg_temp.starts(1) + interval '2 days', true),
    (5, 3, pg_temp.starts(0), false)
  ) t(n, c, at, undone);
insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('d1800000-0000-4000-8000-000000000001', 'Season Readers', 'season-readers', 'Book circle', 'Books', 'Gulberg III', 'Weekly');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  ('e1800000-0000-4000-8000-000000000001', 'd1800000-0000-4000-8000-000000000001', 'c1800000-0000-4000-8000-000000000001',
   'Evening', pg_temp.starts(1), pg_temp.starts(1) + interval '2 hours', 20, 'confirmed');
insert into public.event_attendance (event_id, user_id, visit_id) values
  ('e1800000-0000-4000-8000-000000000001', pg_temp.uid(1), 'a1800000-0000-4000-8000-000000000001');

-- Before it closes.
select is(pg_temp.to_open(1), null, 'no result before the season is closed');
select is(jsonb_array_length(pg_temp.past(1) -> 'seasons'), 0, 'and no past season');
select is(pg_temp.past(1) -> 'best_rank', 'null'::jsonb, 'and no best rank');

-- Closing. Nine minutes into this month last month waits, because a visit can still be undone.
select is(private.close_seasons(pg_temp.starts(0) + interval '9 minutes'), 2, 'older seasons close, however late');
select ok((select closed_at is null from public.seasons where id = pg_temp.sid(1)), 'last month waits for the undo window');
select is((select count(*) from public.season_results where season_id = pg_temp.sid(1)), 0::bigint, 'with no results yet');
select is(private.close_seasons(pg_temp.starts(0) + interval '10 minutes'), 1, 'after 10 minutes last month closes');
select is(pg_temp.results(1), '1 1 100, 3 2 90, 4 3 80, 2 4 80, 5 5 20',
  'final places: the tie to whoever was first, and the hidden person keeps theirs');
select is((select concat_ws(',', people, top_xp) from public.seasons where id = pg_temp.sid(1)), '5,100',
  'the season keeps how many took part and the top XP');
select is(private.close_seasons(pg_temp.starts(0) + interval '20 minutes'), 0, 'closing again closes nothing');
select is(public.close_ended_seasons(), 0, 'nor does the scheduled function');
select is(pg_temp.results(1), '1 1 100, 3 2 90, 4 3 80, 2 4 80, 5 5 20', 'and the results are the same');
select ok((select closed_at = pg_temp.starts(0) + interval '10 minutes' from public.seasons where id = pg_temp.sid(1)),
  'as is when it closed');

-- One open season per city.
select is((select count(*) from public.seasons where city = 'Closeton' and starts_at <= now() and ends_at > now()), 1::bigint,
  'the next season is open');
select is((select count(*) from public.seasons where city = 'Newton'), 1::bigint, 'and one in a city with a live café and no season');
select is((select count(*) from (select city from public.seasons where closed_at is null group by city having count(*) > 1) x),
  0::bigint, 'no city has two open seasons');
select ok((select closed_at is null and people is null from public.seasons where id = pg_temp.sid(0)), 'the running season is not closed');
select throws_ok($$ insert into public.seasons (city, starts_at, ends_at)
  values ('Closeton', pg_temp.starts(0) + interval '1 day', pg_temp.starts(-1)) $$, '23514', null, 'a season is a whole month');
select throws_ok($$ insert into public.seasons (city, starts_at, ends_at)
  values ('Closeton', pg_temp.starts(0), pg_temp.starts(-1)) $$, '23505', null, 'and a city has it once');

-- Past seasons.
select is((select array_agg(p.v ->> 'season' order by p.o)
             from jsonb_array_elements(pg_temp.past(1) -> 'seasons') with ordinality p(v, o)),
  array[pg_temp.month(1), pg_temp.month(2), pg_temp.month(4)], 'past seasons, newest first');
select is((pg_temp.past(1) ->> 'best_rank')::integer, 1, 'the best rank');
select is((select string_agg(p.v ->> 'rank', ',' order by p.o)
             from jsonb_array_elements(pg_temp.past(1) -> 'seasons') with ordinality p(v, o)), '1,2,2', 'the rank of each');
select is(pg_temp.past(1) -> 'seasons' -> 0 -> 'before', jsonb_build_object('season', pg_temp.month(2), 'rank', 2),
  'the season before');
select is(pg_temp.past(1) -> 'seasons' -> 1 -> 'before', 'null'::jsonb, 'only the month directly before counts');
select is((select string_agg(p.v ->> 'best', ',' order by p.o)
             from jsonb_array_elements(pg_temp.past(1) -> 'seasons') with ordinality p(v, o)), 'true,false,false',
  'best means better than every season before');
select is((select concat_ws(',', s ->> 'xp', s ->> 'people', s ->> 'top_xp', s ->> 'cafes', s ->> 'events')
             from (select pg_temp.past(1) -> 'seasons' -> 0 as s) x), '100,5,100,2,1',
  'XP, people, top XP, and what they did: an undone visit and next month''s do not count');
select is(pg_temp.names(pg_temp.past(1) -> 'seasons' -> 0 -> 'top'), '1 Person 1, 2 hidden, 3 Person 4', 'the top three');
select is(pg_temp.past(1) -> 'seasons' -> 0 -> 'top' -> 1, '{"rank": 2, "xp": 90, "you": false, "hidden": true}'::jsonb,
  'a hidden person there is a place and XP, nothing else');
select ok(pg_temp.past(1)::text !~ '9230018|18000000-|Person 3', 'and nothing says who they are');
select is(pg_temp.past(1) -> 'current' ->> 'season', pg_temp.month(0), 'the season now');
select is(pg_temp.names(pg_temp.past(3) -> 'seasons' -> 0 -> 'top'), '1 Person 1, 2 Person 3, 3 Person 4',
  'hidden: they see their own result in its place');
select is((select concat_ws(',', s ->> 'rank', s ->> 'people', s ->> 'top_xp')
             from (select pg_temp.past(3) -> 'seasons' -> 0 as s) x), '2,5,100', 'hidden: with the same counts as everyone');
select is(jsonb_array_length(pg_temp.past(6) -> 'seasons'), 0, 'no XP ever: no past seasons');
select is(pg_temp.past(6) -> 'joined_on', 'null'::jsonb, 'and no day joined');

-- Frozen: XP, hiding and deleting an account later move nobody's place.
update public.season_totals set xp = 500 where user_id = pg_temp.uid(5) and season_id = pg_temp.sid(1);
update public.users set hidden_from_boards = true where id = pg_temp.uid(4);
update public.users set hidden_from_boards = false where id = pg_temp.uid(3);
select is(private.close_seasons(now() + interval '1 second'), 0, 'nothing closes twice');
select is(pg_temp.results(1), '1 1 100, 3 2 90, 4 3 80, 2 4 80, 5 5 20', 'the results stand');
select is(pg_temp.names(pg_temp.past(1) -> 'seasons' -> 0 -> 'top'), '1 Person 1, 2 Person 3, 3 hidden',
  'someone who hides later loses their name there, someone who shows again gets it back, and nobody moves');
select pg_temp.login(1);
select is(public.season_board('Closeton', pg_temp.month(1)) -> 'people', '5'::jsonb, 'the board of a closed season is the frozen one');
select is(pg_temp.names(public.season_board('Closeton', pg_temp.month(1)) -> 'top') || ', '
    || pg_temp.names(public.season_board('Closeton', pg_temp.month(1)) -> 'list'),
  '1 Person 1, 2 Person 3, 3 hidden, 4 Person 2, 5 Person 5', 'with the hidden person in place');
reset role;
delete from auth.users where id = pg_temp.uid(2);
select is(pg_temp.results(1), '1 1 100, 3 2 90, 4 3 80, 5 5 20', 'a deleted account takes only its own result');

-- The result opens once.
select is(pg_temp.to_open(1), pg_temp.month(1), 'last month''s result is waiting');
select is(pg_temp.to_open(6), null, 'not for someone with no XP last month');
select pg_temp.login(1);
select is(public.mark_season_result_seen('Closeton', pg_temp.month(1)), true, 'it is marked seen');
select is(public.mark_season_result_seen('Closeton', pg_temp.month(1)), false, 'once');
select is(public.season_result_to_open('Closeton'), null, 'and never opens by itself again');

-- Row rules.
select is((select count(*) from public.season_results where user_id <> pg_temp.uid(1)), 0::bigint, 'you read your own results only');
select throws_ok('update public.season_results set rank = 1', '42501', null, 'nobody writes a result');
select throws_ok('select public.close_ended_seasons()', '42501', null, 'or closes a season');
reset role;
select is(pg_temp.to_open(5), pg_temp.month(1), 'one person seeing theirs leaves everyone else''s waiting');
select ok(not has_function_privilege('anon', 'public.my_past_seasons(text)', 'execute')
  and not has_function_privilege('anon', 'public.close_ended_seasons()', 'execute')
  and has_function_privilege('service_role', 'public.close_ended_seasons()', 'execute'),
  'the scheduler closes seasons, and nobody signed out reads any');

select * from finish();
rollback;
