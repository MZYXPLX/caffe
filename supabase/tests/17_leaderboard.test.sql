-- The people board (11.1): order, ties, the window around you, hidden people, no XP, row rules.
begin;
create extension if not exists pgtap with schema extensions;
select plan(63);
-- The leaderboard is hidden and its board is closed (20270124110000). Opened here, so that the kept code stays tested.
grant execute on function public.season_board(text, text) to authenticated;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('17000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- The board as person n sees it.
create function pg_temp.board(n integer, city text default 'Boardville') returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.login(n);
  r := public.season_board(city);
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- "first-last,count" of the list's ranks.
create function pg_temp.span(b jsonb) returns text language sql as $$
  select concat_ws(',', min((p ->> 'rank')::int) || '-' || max((p ->> 'rank')::int), count(*))
    from jsonb_array_elements(b -> 'list') p
$$;
-- "rank name" of each place, in the order given; "2 hidden" for a hidden person.
create function pg_temp.names(l jsonb) returns text language sql as $$
  select string_agg((p.v ->> 'rank') || ' ' || coalesce(p.v ->> 'name', case when (p.v ->> 'hidden')::boolean then 'hidden' end), ', ' order by p.o)
    from jsonb_array_elements(l) with ordinality p(v, o)
$$;
create function pg_temp.sides(b jsonb) returns text language sql as $$
  select concat_ws(',', b ->> 'people', coalesce(b -> 'you' ->> 'rank', 'none'), b ->> 'above', b ->> 'below')
$$;

-- Invented people. 1 to 120 hold places 1 to 120 in Boardville, 121 has no XP.
insert into auth.users (id, phone)
select pg_temp.uid(n), '923001700' || lpad(n::text, 3, '0') from generate_series(1, 140) n;
update public.users u set display_name = 'Person ' || n
  from generate_series(1, 140) n where u.id = pg_temp.uid(n);
insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), private.season_for('Boardville', now()), 10 * (121 - n), now()
  from generate_series(1, 120) n;

-- The middle.
select is(pg_temp.sides(pg_temp.board(60)), '120,60,59,60', 'middle: people, rank, above and below');
select is(pg_temp.span(pg_temp.board(60)), '11-110,100', 'middle: 49 above, yourself and 50 below');
select is(pg_temp.names(pg_temp.board(60) -> 'top'), '1 Person 1, 2 Person 2, 3 Person 3', 'middle: the top three');
select is((select count(*) from jsonb_array_elements(pg_temp.board(60) -> 'list') p where (p ->> 'you')::boolean),
  1::bigint, 'middle: you are in the list once');
select is((select array_agg((p.v ->> 'rank')::int order by p.o)
             from jsonb_array_elements(pg_temp.board(60) -> 'list') with ordinality p(v, o)),
  array(select generate_series(11, 110)), 'middle: the list is in rank order with no gaps');
select is(pg_temp.board(60) -> 'you',
  '{"name": "Person 60", "hidden": false, "rank": 60, "xp": 610, "ahead": {"rank": 59, "xp": 10}}'::jsonb,
  'middle: your own row, and the place ahead');

-- The top.
select is(pg_temp.sides(pg_temp.board(1)), '120,1,0,119', 'top: nobody above');
select is(pg_temp.span(pg_temp.board(1)), '4-51,48', 'top: 50 below, less the two in the top three');
select is(pg_temp.board(1) -> 'you' -> 'ahead', 'null'::jsonb, 'top: nobody ahead');
select ok((pg_temp.board(1) -> 'top' -> 0 ->> 'you')::boolean, 'top: you are marked in the top three');
select is((select count(*) from jsonb_array_elements(pg_temp.board(3) -> 'list') p
            where (p ->> 'you')::boolean or (p ->> 'rank')::int <= 3), 0::bigint,
  'third place: the top three, you among them, are not repeated');
select is(pg_temp.span(pg_temp.board(3)), '4-53,50', 'third place: 50 below');
select is(pg_temp.span(pg_temp.board(4)), '4-54,51', 'fourth place: the list starts with you');
select is(pg_temp.span(pg_temp.board(52)), '4-102,99', '52nd: the 49th above is in the top three');
select is(pg_temp.span(pg_temp.board(53)), '4-103,100', '53rd: the first full window');

-- The bottom.
select is(pg_temp.sides(pg_temp.board(120)), '120,120,119,0', 'bottom: nobody below');
select is(pg_temp.span(pg_temp.board(120)), '71-120,50', 'bottom: 49 above and yourself');
select is(pg_temp.span(pg_temp.board(70)), '21-120,100', '70th: exactly 50 below');
select is(pg_temp.span(pg_temp.board(71)), '22-120,99', '71st: 49 left below');

-- No XP this season.
select is(pg_temp.sides(pg_temp.board(121)), '120,none,120,0', 'no XP: no rank, everyone above');
select is(pg_temp.span(pg_temp.board(121)), '72-120,49', 'no XP: the last 49 places');
select is(jsonb_array_length(pg_temp.board(121) -> 'top'), 3, 'no XP: still the top three');
select is(pg_temp.board(121) -> 'you',
  '{"name": "Person 121", "hidden": false, "rank": null, "xp": 0, "ahead": null}'::jsonb, 'no XP: your row');

-- What a board gives away.
select is((select array_agg(distinct k order by k)
             from (select pg_temp.board(60) b) x,
                  jsonb_array_elements(x.b -> 'list' || (x.b -> 'top')) p, jsonb_object_keys(p) k),
  array['hidden', 'name', 'rank', 'xp', 'you'], 'a place holds a name, a rank and XP, and nothing else');
select ok(pg_temp.board(60)::text !~ '9230017|17000000-', 'no phone number and no id anywhere');

-- Hidden people in the list and the top three (D108): 2 and 62 hide, and nobody moves.
update public.users set hidden_from_boards = true where id in (pg_temp.uid(2), pg_temp.uid(62));
select is((select jsonb_agg(p) from jsonb_array_elements(pg_temp.board(60) -> 'list') p where (p ->> 'hidden')::boolean),
  '[{"rank": 62, "xp": 590, "you": false, "hidden": true}]'::jsonb, 'a hidden person in the list: a place and XP, nothing else');
select is(pg_temp.board(60) -> 'top' -> 1, '{"rank": 2, "xp": 1190, "you": false, "hidden": true}'::jsonb,
  'and the same in the top three');
select is(pg_temp.sides(pg_temp.board(60)) || ' ' || pg_temp.span(pg_temp.board(60)), '120,60,59,60 11-110,100', 'the counts and the list stay as they were');
select ok(pg_temp.board(60)::text !~ '9230017|17000000-|"Person 2"|"Person 62"', 'no name, phone number or id of theirs anywhere');
select is((select p from jsonb_array_elements(pg_temp.board(62) -> 'list') p where (p ->> 'you')::boolean),
  '{"rank": 62, "name": "Person 62", "xp": 590, "you": true, "hidden": false}'::jsonb, 'they see their own row as themselves');
select is(pg_temp.names(pg_temp.board(62) -> 'top'), '1 Person 1, 2 hidden, 3 Person 3', 'and another hidden person as everyone does');
select is(pg_temp.board(63) -> 'you' -> 'ahead', '{"rank": 62, "xp": 10}'::jsonb, 'the place ahead can be a hidden person''s');
update public.users set hidden_from_boards = false where id in (pg_temp.uid(2), pg_temp.uid(62));

-- The season itself.
select is(pg_temp.board(60) ->> 'season', to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM'), 'the season is this month');
select is((pg_temp.board(60) ->> 'ends_at')::timestamptz,
  (date_trunc('month', now() at time zone 'Asia/Karachi') + interval '1 month') at time zone 'Asia/Karachi',
  'it ends at midnight in Lahore');
select is(pg_temp.board(60, 'Nowhere'), null, 'a city Commotion is not in has no board');
select pg_temp.login(60);
select is(public.season_board('Boardville', '2020-01'), null, 'a month with no season has no board');
select throws_ok($$ select public.season_board('Boardville', '2020-13') $$, '22023', null, 'a month that does not exist is refused');
reset role;

-- Ties, and hidden people: 131 has 70. 132 and 133 have 50, 133 reached it first. 134 has 60, hidden.
insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), private.season_for('Tieton', now()), xp, now() - ago
  from (values (131, 70, interval '1 minute'), (132, 50, interval '1 minute'),
               (133, 50, interval '2 minutes'), (134, 60, interval '1 minute')) t(n, xp, ago);
select pg_temp.login(134);
select is(public.set_hidden_from_boards(true), true, 'a person can hide');
reset role;
select ok((select hidden_from_boards from public.users where id = pg_temp.uid(134)), 'and the setting is kept');
select is((select count(*) from public.users where id <> pg_temp.uid(134) and hidden_from_boards
             and id in (select pg_temp.uid(n) from generate_series(1, 140) n)), 0::bigint, 'and nobody else is hidden');
select is(pg_temp.names(pg_temp.board(132, 'Tieton') -> 'top'), '1 Person 131, 2 hidden, 3 Person 133',
  'a tie goes to whoever reached it first, and a hidden person keeps their place');
select is(pg_temp.sides(pg_temp.board(132, 'Tieton')), '4,4,3,0', 'a hidden person is counted');
select is(pg_temp.board(132, 'Tieton') -> 'you' -> 'ahead', '{"rank": 2, "xp": 10}'::jsonb,
  'the place ahead has more XP: a tie is skipped, a hidden person is not');
select ok(pg_temp.board(132, 'Tieton')::text !~ 'Person 134', 'a hidden name is nowhere on the board');
select is(pg_temp.names(pg_temp.board(134, 'Tieton') -> 'top'), '1 Person 131, 2 Person 134, 3 Person 133',
  'hidden: they see themselves in their place');
select is(pg_temp.sides(pg_temp.board(134, 'Tieton')), '4,2,1,2', 'hidden: they count themselves');
select is(pg_temp.board(134, 'Tieton') -> 'you',
  '{"name": "Person 134", "hidden": true, "rank": 2, "xp": 60, "ahead": {"rank": 1, "xp": 10}}'::jsonb,
  'hidden: their XP is kept');
select pg_temp.login(134);
select is(public.set_hidden_from_boards(false), false, 'a person can show again');
select throws_ok('select public.set_hidden_from_boards(null)', '22023', null, 'hidden is true or false');
reset role;
select is(pg_temp.sides(pg_temp.board(132, 'Tieton')), '4,4,3,0', 'shown again: nobody moves');
select is(pg_temp.names(pg_temp.board(132, 'Tieton') -> 'top'), '1 Person 131, 2 Person 134, 3 Person 133', 'and their name is back');

-- A real visit: the board shows what the ledger says, and staff have no place from their own café.
insert into public.brands (id, name, card_slots, reward_text) values
  ('b1700000-0000-4000-8000-000000000001', 'Scan Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, 'c1700000-0000-4000-8000-000000000001', 'b1700000-0000-4000-8000-000000000001', 'Scan Café',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Scantown', 'live');
select is(pg_temp.sides(pg_temp.board(1, 'Scantown')), '0,none,0,0', 'a new month with no XP yet has an empty board');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  ('f1700000-0000-4000-8000-000000000001', 'c1700000-0000-4000-8000-000000000001', 'Bilal', 'barista', pg_temp.uid(136));
insert into public.counter_devices (id, cafe_id) values
  ('e1700000-0000-4000-8000-000000000001', 'c1700000-0000-4000-8000-000000000001');
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-17'), 'e1700000-0000-4000-8000-000000000001', 'c1700000-0000-4000-8000-000000000001',
   'f1700000-0000-4000-8000-000000000001', now(), now() + interval '1 hour');
insert into public.devices (id, user_id, platform)
select ('d1700000-0000-4000-8000-000000000' || n)::uuid, pg_temp.uid(n), 'android' from generate_series(135, 136) n;
insert into private.device_secrets (device_id, totp_secret)
select ('d1700000-0000-4000-8000-000000000' || n)::uuid, extensions.gen_random_bytes(20) from generate_series(135, 136) n;
create function pg_temp.visit(n integer, drinks integer) returns jsonb language sql as $$
  select public.staff_record_visit('tok-17', 'caffe1:' || s.device_id || ':'
           || private.totp_code(s.totp_secret, private.code_window(now())), drinks)
    from private.device_secrets s where s.device_id = ('d1700000-0000-4000-8000-000000000' || n)::uuid
$$;
create temp table visited as select pg_temp.visit(135, 2) as r;
select is(pg_temp.visit(136, 2) ->> 'status', 'staff_here', 'staff earn nothing at their own café');
select is(pg_temp.names(pg_temp.board(136, 'Scantown') -> 'top'), '1 Person 135', 'so they have no place on the board');
select is((pg_temp.board(135, 'Scantown') -> 'you' ->> 'xp')::integer,
  (select sum(delta)::integer from public.xp_ledger where user_id = pg_temp.uid(135)), 'the board shows what the ledger says');
select public.staff_undo_visit('tok-17', (select (r ->> 'visit_id')::uuid from visited));
select is(pg_temp.sides(pg_temp.board(135, 'Scantown')), '0,none,0,0', 'an undone visit takes the place with it');

-- Row rules.
insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
select pg_temp.uid(n), private.season_for('Tieton', now()), 'Tieton', 10, 'visit', 'test17-' || n
  from (values (131), (132)) t(n);
select pg_temp.login(131);
select is((select count(*) from public.xp_ledger), 1::bigint, 'you read your own XP rows only');
select is((select count(*) from public.season_totals where user_id <> pg_temp.uid(131)), 0::bigint, 'and no other total');
select throws_ok($$ update public.season_totals set xp = 9999 $$, '42501', null, 'nobody writes a total');
select throws_ok($$ insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
  select pg_temp.uid(131), id, city, 10, 'visit', 'cheat' from public.seasons limit 1 $$, '42501', null, 'or XP');
select throws_ok($$ update public.seasons set people = 1 $$, '42501', null, 'or a season');
reset role;
select ok(not has_function_privilege('anon', 'public.season_board(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.set_hidden_from_boards(boolean)', 'execute'),
  'nobody signed out reads a board or hides anyone');
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.season_board('Boardville') $$, '42501', null, 'the board needs a person');

select * from finish();
rollback;
