-- One-time cards for the team: making a batch, what is kept of a code, a batch's numbers, withdrawing
-- one, and that nobody else can. All cafés and people are invented.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '132000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_counter() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

-- Person 1 is on the team, 2 owns café 1, 3 and 4 are customers.
insert into auth.users (id, phone) select pg_temp.uid(n), '923013200' || lpad(n::text, 3, '0') from generate_series(1, 4) n;
update public.users set display_name = 'Team Person' where id = pg_temp.uid(1);
insert into public.admins (user_id) values (pg_temp.uid(1));
insert into public.brands (id, name, card_slots, reward_text)
values (pg_temp.id('b1', 1), 'Batch Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status)
select pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Batch Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Batch Area', 'Batchtown', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), null, 'Barista', 'barista'),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 1), pg_temp.uid(2), 'Owner', 'owner');
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('d1', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
values (private.secret_digest('tok-132'), pg_temp.id('d1', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now(), now() + interval '1 hour');
create temporary table made (n integer, answer jsonb);
grant select, insert on made to anon, authenticated;
create function pg_temp.code(batch integer, card integer) returns text language sql as $$
  select answer -> 'cards' -> (card - 1) ->> 'code' from made where n = batch
$$;
create function pg_temp.batch(b integer) returns uuid language sql as $$ select (answer #>> '{batch,id}')::uuid from made where n = b $$;

-- Making ---------------------------------------------------------------------------------------------
select pg_temp.login(1);
select throws_ok($$ select public.team_make_cards(pg_temp.id('c1', 1), 0) $$, '22023', null, 'a batch has at least 1 card');
select throws_ok($$ select public.team_make_cards(pg_temp.id('c1', 1), 201) $$, '22023', null, 'and at most 200');
select throws_ok($$ select public.team_make_cards(pg_temp.id('c1', 1), null) $$, '22023', null, 'and a number of them');
select throws_ok($$ select public.team_make_cards(pg_temp.id('c1', 9), 5) $$, 'P0002', null, 'for a café there is');
select is(public.team_card_batches(pg_temp.id('c1', 1)), '[]'::jsonb, 'a café starts without cards');
insert into made values (1, public.team_make_cards(pg_temp.id('c1', 1), 5));
insert into made values (2, public.team_make_cards(pg_temp.id('c1', 1), 3));
insert into made values (3, public.team_make_cards(pg_temp.id('c1', 2), 200));
select is((select answer -> 'cafe' from made where n = 1), jsonb_build_object('id', pg_temp.id('c1', 1), 'name', 'Batch Café 1'), 'the answer names the café');
select is((select answer -> 'batch' from made where n = 1) - 'id' - 'made_at', '{"first": 1, "last": 5, "made_by": "Team Person", "unused": 5, "on": 0, "used": 0, "over": 0, "withdrawn_at": null, "withdrawn_by": null}', 'and the batch');
select is((select string_agg(c ->> 'number', ',') from made, jsonb_array_elements(answer -> 'cards') c where n = 2), '6,7,8', 'numbers go on where the last batch stopped');
select is((select answer #>> '{batch,first}' from made where n = 3), '1', 'and start at 1 at another café');
select is((select count(distinct c ->> 'code') from made, jsonb_array_elements(answer -> 'cards') c where c ->> 'code' ~ '^[0-9a-f]{32}$'), 208::bigint, 'every code is its own, 32 characters long');
reset role;
select is((select count(*) from made, jsonb_array_elements(answer -> 'cards') c
             join private.one_time_cards k on k.code_hash = extensions.digest(c ->> 'code', 'sha256') and k.number = (c ->> 'number')::integer), 208::bigint, 'each card keeps the digest of its code');
select ok(not exists (select 1 from private.one_time_cards k where to_jsonb(k)::text like '%' || pg_temp.code(1, 1) || '%'), 'and never the code');

-- What became of a batch -----------------------------------------------------------------------------
select pg_temp.as_counter();
select is(public.staff_switch_on_card('tok-132', 'https://thecommotion.app/c/' || pg_temp.code(1, n), 1) ->> 'status', 'on', 'card ' || n || ' is switched on')
  from generate_series(1, 4) n;
select is(public.staff_switch_off_card('tok-132', (public.staff_card('tok-132', pg_temp.code(1, 4)) #>> '{card,id}')::uuid) ->> 'status', 'off', 'card 4 is off again');
select pg_temp.login(3);
select is(public.use_card(pg_temp.code(1, 1)) ->> 'status', 'recorded', 'card 1 is used');
reset role;
update private.one_time_cards set works_until = now() where cafe_id = pg_temp.id('c1', 1) and number = 2;
select pg_temp.login(1);
select is((select string_agg(b ->> 'first', ',') from jsonb_array_elements(public.team_card_batches(pg_temp.id('c1', 1))) b
            where b ->> 'last' in ('5', '8')) in ('1,6', '6,1'), true, 'the team sees both batches of the café');
select is((select b - 'id' - 'made_at' - 'made_by' from jsonb_array_elements(public.team_card_batches(pg_temp.id('c1', 1))) b where b ->> 'first' = '1'),
  '{"first": 1, "last": 5, "unused": 2, "on": 1, "used": 1, "over": 1, "withdrawn_at": null, "withdrawn_by": null}', 'with what became of the cards');

-- Withdrawing ----------------------------------------------------------------------------------------
select throws_ok($$ select public.team_withdraw_cards(pg_temp.id('ba', 9)) $$, 'P0002', null, 'no such batch');
select is(public.team_withdraw_cards(pg_temp.batch(1)) - 'id' - 'made_at' - 'made_by' - 'withdrawn_at',
  '{"first": 1, "last": 5, "unused": 0, "on": 0, "used": 1, "over": 0, "withdrawn_by": "Team Person"}', 'the team withdraws a batch');
select throws_ok($$ select public.team_withdraw_cards(pg_temp.batch(1)) $$, '55000', null, 'once');
select pg_temp.login(4);
select is(public.use_card(pg_temp.code(1, 3)) ->> 'status', 'withdrawn', 'a card that was on stops working');
select pg_temp.login(3);
select is(public.use_card(pg_temp.code(1, 1)) ->> 'status', 'recorded', 'the visit of the used one stays');
select pg_temp.as_counter();
select is(public.staff_switch_on_card('tok-132', pg_temp.code(1, 5), 1) ->> 'status', 'withdrawn', 'a new one cannot be switched on');
select is(public.staff_switch_on_card('tok-132', pg_temp.code(2, 1), 1) ->> 'status', 'on', 'the other batch goes on');
reset role;

-- Nobody else ----------------------------------------------------------------------------------------
select pg_temp.login(2);
select throws_ok($$ select public.team_make_cards(pg_temp.id('c1', 1), 5) $$, '42501', null, 'an owner cannot make cards');
select throws_ok($$ select public.team_card_batches(pg_temp.id('c1', 1)) $$, '42501', null, 'nor see the batches');
select throws_ok($$ select public.team_withdraw_cards(pg_temp.batch(2)) $$, '42501', null, 'nor withdraw one');
select pg_temp.as_counter();
select throws_ok($$ select public.team_make_cards(pg_temp.id('c1', 1), 5) $$, '42501', null, 'and the counter phone cannot either');
reset role;
select is((select count(*) from private.card_batches where cafe_id = pg_temp.id('c1', 1)), 2::bigint, 'none of them made one');

select * from finish();
rollback;
