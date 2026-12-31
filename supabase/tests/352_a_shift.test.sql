-- A whole shift at a counter through the server's functions, with what the customer's phone reads beside it
-- (e2e/flows/52-a-shift.yaml taps it): PIN, scan, a drink too few, undo, the right order, a free drink by the code and one by
-- its digits on somebody else's shift, codes that are refused, and the owner who turns the counter off. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir journeys_world.inc
create function pg_temp.off(n integer, p_pin text) returns text language plpgsql as $$
declare
  r text := pg_temp.act(0, format('select x.status from public.counter_turn_off(%L, %L, %L) x', (select secret from counter), pg_temp.uid(300 + n), p_pin));
begin
  return r;
end $$;
create function pg_temp.ends() returns text language sql as $$ select pg_temp.act(0, format('select public.counter_lock(%L)', pg_temp.token())) $$;
create function pg_temp.types(p_digits text) returns text language sql as $$
  select pg_temp.says(pg_temp.act(0, format('select public.staff_scan_digits(%L, %L)', pg_temp.token(), p_digits)))
$$;

-- Barista One ---------------------------------------------------------------------------------------------------------
select is(pg_temp.scan(3), 'CF003', 'with nobody on shift the counter scans nothing');
select is(pg_temp.starts(1, '3333') || ', ' || pg_temp.starts(1, '2222'), 'wrong_pin 4, ok', 'somebody else''s PIN does not start a shift, their own does');
select is(pg_temp.scan(3) || ', ' || pg_temp.wallet(3), 'ok 0/6, no card, 0 waiting', 'a first scan adds nothing by itself');
select is(pg_temp.add(3, 1) || ', ' || pg_temp.wallet(3), 'recorded 1/6, 1/6, 0 waiting', 'one drink');
select is(pg_temp.add(3, 8) || ', ' || pg_temp.wallet(3), 'recorded 1/6, 1/6, 0 waiting', 'the same code with another number of drinks changes nothing');
select is(pg_temp.scan(3), 'ok 1/6 again', 'and scanned again it says so');
select is(pg_temp.undo(3) || ', ' || pg_temp.wallet(3), 'undone 0/6, 0, 0 waiting', 'it was the wrong number: undone');
select is(pg_temp.undo(3) || ', ' || pg_temp.wallet(3), 'already_undone, 0, 0 waiting', 'once');
select is(pg_temp.scan(3), 'undone', 'the code on the screen is spent, so the counter waits for the next');
select is(pg_temp.scan(3, 9), 'invalid_pass', 'a screenshot of a while ago is no code');
select pg_temp.next_code();
select is(pg_temp.add(3, 13) || ', ' || pg_temp.wallet(3), 'recorded 1/6 +2, 1/6, 2 waiting', 'thirteen drinks: the card is full twice, and one punch starts the next');
select is(pg_temp.gives(3, pg_temp.drink(3)) || ', ' || pg_temp.wallet(3), 'redeemed 1/6 +1, 1/6, 1 waiting', 'the counter gives one free drink');
select is(pg_temp.gives(4, pg_temp.drink(3)) || ', ' || pg_temp.wallet(3), 'not_this_customer, 1/6, 1 waiting', 'somebody else''s code does not get the other');
create temporary table first_shift as select pg_temp.token() as token;
select is(pg_temp.ends(), 'true', 'the shift ends');
select is(pg_temp.scan(3) || ', ' || pg_temp.gives(3, pg_temp.drink(3)), 'CF003, CF003', 'and with it all that the counter could do');

-- Barista Two ---------------------------------------------------------------------------------------------------------
create temporary table digits as select pg_temp.act(3, format('select public.my_reward_digits(%L, %L)', pg_temp.drink(3), (select device from phones where n = 3)))::jsonb ->> 'digits' as is_;
select is(pg_temp.types((select is_ from digits)), 'CF003', 'the digits of the second drink work on no phone without a shift');
select is(pg_temp.starts(2, '3333'), 'ok', 'somebody else starts');
select isnt(pg_temp.token(), (select token from first_shift), 'with a shift of their own');
create temporary table left_ as select pg_temp.drink(3) as id;
select is(pg_temp.types((select is_ from digits)) || ', ' || pg_temp.wallet(3), 'ok 1/6 +1, 1/6, 1 waiting', 'typed, the digits open the drink and use nothing');
select is(pg_temp.gives(3, (select id from left_)) || ', ' || pg_temp.wallet(3), 'redeemed 1/6, 1/6, 0 waiting', 'then it is given');
select is(pg_temp.types((select is_ from digits)), 'wrong_digits', 'the same digits open nothing any more');
select is(pg_temp.gives(3, (select id from left_)) || ', ' || pg_temp.wallet(3), 'already_redeemed, 1/6, 0 waiting', 'nor does the drink go twice');
select is((select string_agg(s.display_name, ', ' order by r.created_at, s.display_name) from public.rewards r join public.cafe_staff s on s.id = r.redeemed_staff_id where r.user_id = pg_temp.uid(3)), 'Barista One, Barista Two', 'who gave which is kept');

-- The end of the day --------------------------------------------------------------------------------------------------
select is(pg_temp.off(2, '3333') || ', ' || pg_temp.scan(3), 'not_owner, ok 1/6 again', 'a barista cannot turn the counter off');
select is(pg_temp.off(3, '1111'), 'ok', 'the owner can');
select is(concat_ws(', ', pg_temp.scan(3), pg_temp.starts(1, '2222')), 'CF003, CF001', 'the shift that was open is over, and no PIN starts another');
select is(pg_temp.wallet(3), '1/6, 0 waiting', 'the customer keeps what the day gave');

select * from finish();
rollback;
