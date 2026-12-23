-- One-time cards on the counter phone: the code in a link, the end of a café's day, looking a card up,
-- switching it on and off, the day it is tied to, and who can call or read any of it. All invented.
begin;
create extension if not exists pgtap with schema extensions;
select plan(63);

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '130000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.code(n integer) returns text language sql immutable as $$ select lpad(to_hex(n), 32, '0') $$;
create function pg_temp.look(tok integer, n integer) returns jsonb language sql as $$
  select public.staff_card('tok-130-' || tok, 'https://thecommotion.app/c/' || pg_temp.code(n))
$$;
create function pg_temp.switch_on(tok integer, n integer, drinks integer) returns jsonb language sql as $$
  select public.staff_switch_on_card('tok-130-' || tok, 'https://thecommotion.app/c/' || pg_temp.code(n), drinks)
$$;
create function pg_temp.switch_off(tok integer, n integer) returns jsonb language sql as $$
  select public.staff_switch_off_card('tok-130-' || tok, pg_temp.id('ca', n))
$$;
create function pg_temp.numbers(list text) returns text language sql as $$
  select string_agg(c ->> 'number', ',') from jsonb_array_elements(public.staff_cards('tok-130-1') -> list) c
$$;

-- Brand 1 has cafés 1 and 2, brand 2 café 3. Baristas 1 and 2 are at café 1, 3 at café 2, 4 at café 3.
insert into auth.users (id, phone) select pg_temp.uid(n), '923013000' || lpad(n::text, 3, '0') from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan)
select pg_temp.id('b1', n), 'Card Brand ' || n, 6, '6 punches = 1 free drink', 12 from generate_series(1, 2) n;
insert into public.cafes (id, brand_id, name, location, area, city, status)
select pg_temp.id('c1', n), pg_temp.id('b1', b), 'Card Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Card Area', 'Cardtown', 'live'
  from (values (1, 1), (2, 1), (3, 2)) t(n, b);
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.id('f1', n), pg_temp.id('c1', c), 'Barista ' || n, 'barista' from (values (1, 1), (2, 1), (3, 2), (4, 3)) t(n, c);
insert into public.counter_devices (id, cafe_id)
select pg_temp.id('d1', n), pg_temp.id('c1', c) from (values (1, 1), (2, 1), (3, 2), (4, 3)) t(n, c);
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-130-' || n), pg_temp.id('d1', n), pg_temp.id('c1', c), pg_temp.id('f1', n), now(), now() + interval '1 hour'
  from (values (1, 1), (2, 1), (3, 2), (4, 3)) t(n, c);
insert into private.card_batches (id, cafe_id) select pg_temp.id('ba', n), pg_temp.id('c1', 1) from generate_series(1, 2) n;
insert into private.one_time_cards (id, batch_id, cafe_id, number, code_hash)
select pg_temp.id('ca', n), pg_temp.id('ba', case when n = 9 then 2 else 1 end), pg_temp.id('c1', 1), n, private.secret_digest(pg_temp.code(n))
  from generate_series(1, 9) n;

-- The code -------------------------------------------------------------------------------------------
select is(private.one_time_card_code(pg_temp.code(171)), pg_temp.code(171), 'the code alone is read');
select is(private.one_time_card_code(' https://thecommotion.app/c/' || upper(pg_temp.code(171)) || '/ '), pg_temp.code(171), 'and the link, in capitals');
select is(private.one_time_card_code('http://www.thecommotion.app/c/' || pg_temp.code(171) || '?from=camera'), pg_temp.code(171), 'and with something behind it');
select is(private.one_time_card_code('https://example.com/c/' || pg_temp.code(171)), null, 'not the link of another site');
select is(private.one_time_card_code(pg_temp.code(171) || '0'), null, 'nor a longer code');
select is(private.one_time_card_code(null), null, 'nor nothing');

-- The café's day. 4 Jan 2027 is a Monday -------------------------------------------------------------
create function pg_temp.day_end(at text, hours text) returns text language sql as $$
  select to_char(private.cafe_day_end(hours::jsonb, at::timestamp at time zone 'Asia/Karachi') at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI')
$$;
select is(pg_temp.day_end('2027-01-04 14:00', '{}'), '2027-01-05 00:00', 'without hours a day ends at midnight');
select is(pg_temp.day_end('2027-01-04 14:00', '{"mon": [["08:00", "18:00"]]}'), '2027-01-05 00:00', 'also when the café closes before');
select is(pg_temp.day_end('2027-01-04 23:30', '{"mon": [["12:00", "02:00"]]}'), '2027-01-05 02:00', 'a café open past midnight ends its day when it closes');
select is(pg_temp.day_end('2027-01-05 01:30', '{"mon": [["12:00", "02:00"]], "tue": [["12:00", "03:00"]]}'), '2027-01-05 02:00', 'after midnight it is still the day before');
select is(pg_temp.day_end('2027-01-05 02:00', '{"mon": [["12:00", "02:00"]], "tue": [["12:00", "03:00"]]}'), '2027-01-06 03:00', 'once it has closed the new day counts');
select is(pg_temp.day_end('2027-01-04 09:00', '{"mon": [["08:00", "11:00"], ["18:00", "01:00"]]}'), '2027-01-05 01:00', 'the last of two openings counts');
select is(pg_temp.day_end('2027-01-04 14:00', '{"tue": [["08:00", "02:00"]]}'), '2027-01-05 00:00', 'a day it is closed ends at midnight');

-- Looking a card up ----------------------------------------------------------------------------------
select pg_temp.as_counter();
select is(pg_temp.look(1, 1) - 'card', '{"status": "ok", "max_drinks": 12}', 'a barista scans a new card');
select is(pg_temp.look(1, 1) -> 'card', jsonb_build_object('id', pg_temp.id('ca', 1), 'number', 1, 'state', 'new', 'drinks', null,
  'switched_on_at', null, 'switched_on_by', null, 'works_until', null, 'used_at', null, 'customer', null, 'visit_id', null, 'undone', false), 'nothing has happened to it');
select is(pg_temp.look(1, 99), '{"status": "not_a_card"}', 'an unknown code');
select is(public.staff_card('tok-130-1', 'caffe1:x:123456'), '{"status": "not_a_card"}', 'a customer''s pass is no card');
select is(public.staff_card('tok-130-1', null), '{"status": "not_a_card"}', 'nor is nothing');
select is(pg_temp.look(3, 1), '{"status": "other_cafe"}', 'another café of the brand has its own cards');
select is(pg_temp.look(4, 1), '{"status": "other_cafe"}', 'and so has another brand');
select throws_ok($$ select pg_temp.look(8, 1) $$, 'CF003', null, 'no card without a shift');

-- On and off -----------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.switch_on(1, 1, 0) $$, '22023', null, 'a card has at least 1 drink');
select throws_ok($$ select pg_temp.switch_on(1, 1, null) $$, '22023', null, 'and a number of them');
select throws_ok($$ select pg_temp.switch_on(8, 1, 1) $$, 'CF003', null, 'and is not switched on without a shift');
select is(pg_temp.switch_on(1, 1, 13), '{"status": "too_many_drinks", "max_drinks": 12}', 'the limit of a scan is the limit of a card');
select is(pg_temp.switch_on(1, 99, 1), '{"status": "not_a_card"}', 'an unknown code cannot be switched on');
select is(pg_temp.switch_on(3, 1, 1), '{"status": "other_cafe"}', 'nor another café''s card');
select is(pg_temp.look(1, 1) #>> '{card,state}', 'new', 'none of that switched it on');
select is(pg_temp.switch_off(1, 1) ->> 'status', 'not_on', 'a new card cannot be switched off');
select is(pg_temp.switch_on(1, 1, 3) #- '{card,works_until}' #- '{card,switched_on_at}', jsonb_build_object('status', 'on', 'card', jsonb_build_object(
  'id', pg_temp.id('ca', 1), 'number', 1, 'state', 'on', 'drinks', 3, 'switched_on_by', 'Barista 1',
  'used_at', null, 'customer', null, 'visit_id', null, 'undone', false)), 'a barista switches it on with 3 drinks');
reset role;
select is((select works_until from private.one_time_cards where id = pg_temp.id('ca', 1)),
  greatest(private.cafe_day_end('{}', now()), now() + interval '1 hour'), 'until the end of the café''s day, or an hour');
update public.cafes set hours = (select jsonb_object_agg(d, jsonb_build_array(jsonb_build_array(
    to_char(now() at time zone 'Asia/Karachi' - interval '6 hours', 'HH24:MI'), to_char(now() at time zone 'Asia/Karachi' + interval '6 hours', 'HH24:MI'))))
    from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d) where id = pg_temp.id('c1', 1);
select pg_temp.as_counter();
select is(pg_temp.switch_on(2, 2, 1) ->> 'status', 'on', 'another barista switches another on, with hours filled in');
reset role;
select is((select works_until from private.one_time_cards where id = pg_temp.id('ca', 2)),
  greatest(private.cafe_day_end((select hours from public.cafes where id = pg_temp.id('c1', 1)), now()), now() + interval '1 hour'), 'it goes by those hours');
-- As if card 1 had been switched on earlier.
update private.one_time_cards set switched_on_at = now() - interval '1 hour', works_until = now() + interval '10 minutes' where id = pg_temp.id('ca', 1);
select pg_temp.as_counter();
select is((select array[c ->> 'drinks', c ->> 'switched_on_by', c ->> 'state'] from (select pg_temp.switch_on(2, 1, 4) -> 'card' as c) t),
  array['4', 'Barista 2', 'on'], 'a card that is on takes the new drinks and barista');
select is(pg_temp.numbers('on'), '1,2', 'both are on the list');
select is((select array[r ->> 'status', r #>> '{card,state}'] from (select pg_temp.switch_off(1, 1) as r) t), array['off', 'off'], 'any barista of the café switches it off');
select is(pg_temp.switch_off(1, 1) ->> 'status', 'off', 'twice is no problem');
select is(pg_temp.switch_off(3, 2), '{"status": "not_found"}', 'another café''s barista does not find it');
select is(public.staff_switch_off_card('tok-130-1', null), '{"status": "not_found"}', 'nor does anybody without a card');
select throws_ok($$ select pg_temp.switch_off(8, 2) $$, 'CF003', null, 'no switching off without a shift');
select is(pg_temp.numbers('on'), '2', 'the one that is off left the list');
select is(pg_temp.switch_on(1, 1, 2) #>> '{card,state}', 'on', 'the same day it can be switched on again');
reset role;
select is((select works_until from private.one_time_cards where id = pg_temp.id('ca', 1)), now() + interval '10 minutes', 'its day does not move with that');
select is((select switched_off_staff_id from private.one_time_cards where id = pg_temp.id('ca', 1)), null, 'and it is plainly on');

-- Finished cards -------------------------------------------------------------------------------------
update private.one_time_cards set works_until = now() where id = pg_temp.id('ca', 1);
update private.one_time_cards set drinks = 1, staff_id = pg_temp.id('f1', 1), switched_on_at = now(), works_until = now() + interval '2 hours'
 where id in (pg_temp.id('ca', 3), pg_temp.id('ca', 4), pg_temp.id('ca', 9));
update private.one_time_cards set used_at = now() - interval '13 hours' where id = pg_temp.id('ca', 3);
update private.one_time_cards set used_at = now() - interval '11 hours' where id = pg_temp.id('ca', 4);
update private.card_batches set withdrawn_at = now() where id = pg_temp.id('ba', 2);
select pg_temp.as_counter();
select is(pg_temp.look(1, 1) #>> '{card,state}', 'over', 'at the end of its day a card is over');
select is(pg_temp.switch_on(1, 1, 1) ->> 'status', 'over', 'and never on again');
select is(pg_temp.switch_off(1, 1) ->> 'status', 'over', 'there is nothing to switch off');
select is(pg_temp.switch_on(1, 4, 1) ->> 'status', 'used', 'a used card is never on again either');
select is(pg_temp.switch_off(1, 4) ->> 'status', 'used', 'and cannot be switched off');
select is(pg_temp.switch_on(1, 9, 1) ->> 'status', 'withdrawn', 'nor a card of a withdrawn batch');
select is(pg_temp.look(1, 9) #>> '{card,state}', 'withdrawn', 'which stopped while it was on');
select is(pg_temp.numbers('on'), '2', 'the list has what is on');
select is(pg_temp.numbers('used'), '4', 'and what was used in the last 12 hours');
reset role;
update public.cafe_staff set removed_at = now() where id = pg_temp.id('f1', 2);
select pg_temp.as_counter();
select is(pg_temp.look(1, 2) #>> '{card,state}', 'off', 'the card of a barista who left the café is off');
select is(pg_temp.numbers('on'), null, 'and not on the list');
select is(pg_temp.switch_on(1, 2, 1) #>> '{card,switched_on_by}', 'Barista 1', 'another barista can switch it on');
reset role;

-- A card costs nothing until it is used ---------------------------------------------------------------
select is((select count(*) from public.visits where cafe_id = pg_temp.id('c1', 1))
        + (select count(*) from public.punch_ledger where cafe_id = pg_temp.id('c1', 1))
        + (select count(*) from public.flags where cafe_id = pg_temp.id('c1', 1)), 0::bigint, 'switching cards on writes no visit, punch or flag');

-- Who can call and read it ---------------------------------------------------------------------------
select is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
              and p.proname in ('staff_card', 'staff_cards', 'staff_switch_on_card', 'staff_switch_off_card', 'use_card',
                                'team_make_cards', 'team_card_batches', 'team_withdraw_cards')),
  'staff_card,staff_cards,staff_switch_off_card,staff_switch_on_card', 'the counter phone can call the counter''s functions and no others');
select is((select count(*) from unnest(array['card_batches', 'one_time_cards', 'card_tries']) t
             cross join unnest(array['anon', 'authenticated']) r
            where has_table_privilege(r, 'private.' || t, 'select, insert, update, delete')), 0::bigint, 'no client reads or writes the tables');
select is((select count(*) from pg_class where relnamespace = 'private'::regnamespace and relrowsecurity
             and relname in ('card_batches', 'one_time_cards', 'card_tries')), 3::bigint, 'row level security is on');
select pg_temp.login(1);
select throws_ok($$ select * from private.one_time_cards $$, '42501', null, 'a customer cannot read a card');
select throws_ok($$ select private.one_time_card_code('x') $$, '42501', null, 'nor call a helper');
select throws_ok($$ select public.staff_cards(null) $$, 'CF003', null, 'nor see a café''s cards');
reset role;

select * from finish();
rollback;
