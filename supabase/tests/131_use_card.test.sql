-- A customer uses a one-time card: the visit it records, once, every refusal, the limit on tries, undo at
-- the counter, the flags, and two people with the same card at the same moment. All invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(56);

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '131000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create function pg_temp.code(n integer) returns text language sql immutable as $$ select '131' || lpad(to_hex(n), 29, '0') $$;
create function pg_temp.turn_on(n integer, drinks integer, tok integer default 1) returns text language sql as $$
  select public.staff_switch_on_card('tok-131-' || tok, pg_temp.code(n), drinks) ->> 'status'
$$;
create function pg_temp.look(n integer) returns jsonb language sql as $$
  select public.staff_card('tok-131-1', pg_temp.code(n)) -> 'card'
$$;
-- Person p scans card n with their own phone.
create function pg_temp.use(p integer, n integer) returns jsonb language plpgsql as $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  r := public.use_card('https://thecommotion.app/c/' || pg_temp.code(n));
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.tries(p integer) returns bigint language sql as $$
  select count(*) from private.card_tries where user_id = pg_temp.uid(p)
$$;
create function pg_temp.flags(k text, p integer) returns bigint language sql as $$
  select count(*) from public.flags where kind = k and user_id = pg_temp.uid(p)
$$;

-- Baristas 1 and 2 are at café 1, person 20 works at café 2 of the same brand.
insert into auth.users (id, phone) select pg_temp.uid(n), '923013100' || lpad(n::text, 3, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Sara Test' where id = pg_temp.uid(1);
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan)
values (pg_temp.id('b1', 1), 'Use Brand', 6, '6 punches = 1 free drink', 20);
insert into public.cafes (id, brand_id, name, location, area, city, status)
select pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Use Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Use Area', 'Usetown', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), null, 'Barista 1', 'barista'),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 1), null, 'Barista 2', 'barista'),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 2), pg_temp.uid(20), 'Barista 3', 'barista');
insert into public.counter_devices (id, cafe_id) select pg_temp.id('d1', n), pg_temp.id('c1', 1) from generate_series(1, 2) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-131-' || n), pg_temp.id('d1', n), pg_temp.id('c1', 1), pg_temp.id('f1', n), now(), now() + interval '1 hour'
  from generate_series(1, 2) n;
insert into private.card_batches (id, cafe_id) select pg_temp.id('ba', n), pg_temp.id('c1', 1) from generate_series(1, 2) n;
insert into private.one_time_cards (id, batch_id, cafe_id, number, code_hash)
select pg_temp.id('ca', n), pg_temp.id('ba', case when n = 40 then 2 else 1 end), pg_temp.id('c1', 1), n, private.secret_digest(pg_temp.code(n))
  from generate_series(1, 40) n;

-- Signed in only -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok($$ select public.use_card(pg_temp.code(1)) $$, '42501', null, 'a card needs an account');
reset role;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.use_card(pg_temp.code(1)) $$, '42501', null, 'and somebody signed in');
reset role;
select throws_ok($$ select pg_temp.use(99, 1) $$, '42501', null, 'whose account is still there');

-- A visit --------------------------------------------------------------------------------------------
select is(pg_temp.use(1, 1), jsonb_build_object('status', 'not_on', 'cafe', jsonb_build_object('id', pg_temp.id('c1', 1), 'name', 'Use Café 1')), 'a card nobody switched on gives nothing');
select is(pg_temp.turn_on(1, 3), 'on', 'a barista switches it on with 3 drinks');
create temporary table got (k text primary key, r jsonb);
insert into got values ('first', pg_temp.use(1, 1));
select is((select r - 'visit_id' - 'card' - 'customer' from got where k = 'first'), jsonb_build_object(
  'status', 'recorded', 'repeat', false, 'drinks', 3, 'punches_added', 3, 'rewards_created', '[]'::jsonb, 'xp_added', 70,
  'xp', '{"drinks": 30, "first_visit": 40}'::jsonb, 'cafe', jsonb_build_object('id', pg_temp.id('c1', 1), 'name', 'Use Café 1')), '3 punches, and the XP of 3 drinks and a first visit');
select is((select array[v.method, v.staff_id::text, v.drinks::text, v.device_id::text, v.code_window::text, v.event_id::text] from public.visits v
            where v.user_id = pg_temp.uid(1)), array['card', pg_temp.id('f1', 1)::text, '3', null, null, null], 'the visit has the barista who switched the card on');
select is((select punches from public.cards where user_id = pg_temp.uid(1)), 3, 'the punches are on the brand''s card');
select is((select count(*) from private.one_time_cards c join public.visits v on v.id = c.visit_id
            where c.id = pg_temp.id('ca', 1) and c.used_by = v.user_id and c.used_at = v.created_at and c.switched_on_at is not null and c.staff_id = v.staff_id), 1::bigint, 'the card has who switched it on, when, and its use');
select is((select count(*) from public.notifications where user_id = pg_temp.uid(1) and kind = 'punches'), 1::bigint, 'the person is told, as after a scan');
select is(pg_temp.use(1, 1), (select r || '{"repeat": true}' from got where k = 'first'), 'the same person again gets the same answer');
select is(pg_temp.use(2, 1) ->> 'status', 'used', 'anybody else is too late');
select is((select count(*) from public.visits where cafe_id = pg_temp.id('c1', 1)), 1::bigint, 'and there is one visit');
select is((select array[c ->> 'customer', c ->> 'state', c ->> 'drinks'] from (select public.staff_cards('tok-131-2') -> 'used' -> 0 as c) t), array['Sara Test', 'used', '3'], 'the counter sees who used it');
select is(pg_temp.turn_on(1, 3), 'used', 'and cannot switch it on again');

-- The same limits as a scan --------------------------------------------------------------------------
select pg_temp.turn_on(2, 2), pg_temp.turn_on(3, 1), pg_temp.turn_on(4, 1);
select is((select array[r ->> 'punches_added', r ->> 'xp_added'] from (select pg_temp.use(1, 2) as r) t), array['2', '0'], 'a second card the same day punches, and has no XP left after 3 drinks');
select is(pg_temp.flags('card_customer', 1), 0::bigint, 'two cards are nothing special');
select is((select array[jsonb_array_length(r -> 'rewards_created'), (r ->> 'xp_added')::integer] from (select pg_temp.use(1, 3) as r) t), array[1, 0], 'the sixth punch makes a reward');
select is((select detail from public.flags where kind = 'card_customer' and user_id = pg_temp.uid(1) and staff_id = pg_temp.id('f1', 1) and cafe_id = pg_temp.id('c1', 1)),
  '{"cards": 3, "days": 7, "drinks": 6}', 'three cards of one barista used by one person are flagged');
select is(pg_temp.use(1, 4) ->> 'status', 'recorded', 'a flag stops nothing');
select is(pg_temp.flags('card_customer', 1), 1::bigint, 'and is not raised again while it is open');
update private.one_time_cards set used_at = now() - interval '1 hour' where used_by = pg_temp.uid(1);
update public.flags set status = 'dismissed', resolved_at = now() - interval '1 minute' where kind = 'card_customer' and user_id = pg_temp.uid(1);
select pg_temp.turn_on(5, 1), pg_temp.turn_on(6, 1), pg_temp.turn_on(7, 1);
select pg_temp.use(1, 5), pg_temp.use(1, 6);
select is(pg_temp.flags('card_customer', 1), 1::bigint, 'after an answer the cards before it do not count');
select pg_temp.use(1, 7);
select is(pg_temp.flags('card_customer', 1), 2::bigint, 'three new ones do');

select pg_temp.turn_on(12, 14);
select is(jsonb_array_length(pg_temp.use(4, 12) -> 'rewards_created'), 2, 'a big order fills more than one card');
select is((select array[detail ->> 'drinks', staff_id::text] from public.flags where kind = 'large_order' and user_id = pg_temp.uid(4)), array['14', pg_temp.id('f1', 1)::text], 'and is flagged, as a scan of it would be');

-- Undo -----------------------------------------------------------------------------------------------
select pg_temp.turn_on(8, 1, 2), pg_temp.turn_on(9, 2, 2), pg_temp.turn_on(10, 1, 2), pg_temp.turn_on(11, 1, 2);
select pg_temp.use(3, 8), pg_temp.use(3, 9);
select is((select array[r ->> 'status', r ->> 'punches_removed', r ->> 'xp_removed'] from (
    select public.staff_undo_visit('tok-131-1', (pg_temp.look(9) ->> 'visit_id')::uuid) as r) t), array['undone', '2', '20'], 'another barista takes the visit back, found by its card');
select is((select punches from public.cards where user_id = pg_temp.uid(3)), 1, 'the punches are gone');
select is((select array[c ->> 'state', c ->> 'undone'] from (select pg_temp.look(9) as c) t), array['used', 'true'], 'the card stays used');
select is(pg_temp.turn_on(9, 2, 2), 'used', 'and is not switched on again');
select is(pg_temp.use(3, 9) ->> 'status', 'undone', 'the person is told it was undone');
select is(pg_temp.use(5, 9) ->> 'status', 'used', 'nobody else can use it');
select pg_temp.use(3, 10);
select is(pg_temp.flags('card_customer', 3), 0::bigint, 'an undone visit does not count towards the flag');
select pg_temp.use(3, 11);
select is(pg_temp.flags('card_customer', 3), 1::bigint, 'the third that stands does');

-- Refusals -------------------------------------------------------------------------------------------
select pg_temp.turn_on(13, 1), pg_temp.turn_on(14, 1), pg_temp.turn_on(15, 1), pg_temp.turn_on(40, 1);
select is(pg_temp.use(20, 13) ->> 'status', 'staff_here', 'staff of the brand cannot use a card');
select is(pg_temp.tries(20), 0::bigint, 'which is no refused try');
select is(pg_temp.use(6, 13) ->> 'status', 'recorded', 'and leaves the card for the customer');
update private.one_time_cards set works_until = now() where id = pg_temp.id('ca', 14);
select is(pg_temp.use(5, 14) ->> 'status', 'over', 'a card stops at the end of its day');
select public.staff_switch_off_card('tok-131-1', pg_temp.id('ca', 15));
select is(pg_temp.use(5, 15) ->> 'status', 'not_on', 'one that was switched off gives nothing');
update private.card_batches set withdrawn_at = now() where id = pg_temp.id('ba', 2);
select is(pg_temp.use(5, 40) ->> 'status', 'withdrawn', 'nor does one of a withdrawn batch');
select is(pg_temp.tries(5), 4::bigint, 'each of those was a refused try, and so was the used one');
select is((select count(*) from public.visits where user_id in (pg_temp.uid(5), pg_temp.uid(20))), 0::bigint, 'and none wrote a visit');

-- Guessing -------------------------------------------------------------------------------------------
select pg_temp.turn_on(19, 1), pg_temp.turn_on(20, 1), pg_temp.turn_on(21, 1);
select is((select string_agg(distinct (pg_temp.use(8, 900 + n) - 'cafe')::text, ',') from generate_series(1, 10) n), '{"status": "not_a_card"}', 'ten wrong codes are answered');
select is(pg_temp.use(8, 19), jsonb_build_object('status', 'too_many_tries', 'try_again_at', now() + interval '1 hour'), 'after that even a good one is not looked at');
select is(pg_temp.look(19) ->> 'state', 'on', 'it stays on');
select is(pg_temp.use(9, 19) ->> 'status', 'recorded', 'and somebody else can use it');
select pg_temp.use(10, 21);
select count(pg_temp.use(10, 900 + n)) from generate_series(1, 10) n;
select is((select array[r ->> 'status', r ->> 'repeat'] from (select pg_temp.use(10, 21) as r) t), array['recorded', 'true'], 'a card already used still gives its answer');
update private.card_tries set tried_at = now() - interval '1 hour' where user_id = pg_temp.uid(8);
select is(pg_temp.use(8, 20) ->> 'status', 'recorded', 'an hour later they can try again');
select pg_temp.use(8, 950);
select is(pg_temp.tries(8), 1::bigint, 'old tries are not kept');

-- An event does not count, a challenge does -----------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.id('a1', 1), 'Use Circle', 'use-circle-131', 'Book circle', 'Books', 'Use Area', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.id('e1', 1), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Use Evening', now() - interval '1 hour', now() + interval '1 hour', 40, 'confirmed');
insert into private.event_perks (event_id, cafe_id, perk) values (pg_temp.id('e1', 1), pg_temp.id('c1', 1), 'double_punch');
insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at, active)
values (pg_temp.id('ce', 1), private.season_for('Usetown', now()), 'new_cafes', '{"goal": 1}', 'New cafés', 'New', 100, now(), now() + interval '1 day', true);
select pg_temp.turn_on(17, 2);
select is((select array[r ->> 'punches_added', r ->> 'xp_added', r #>> '{xp,challenges}', r ->> 'event'] from (select pg_temp.use(7, 17) as r) t),
  array['2', '160', '100', null], 'during an event a card gives no double punch and no event XP, and moves a challenge');
select is((select count(*) from public.event_attendance where event_id = pg_temp.id('e1', 1))
        + (select count(*) from public.visits where event_id = pg_temp.id('e1', 1)), 0::bigint, 'and nobody was at the event');

-- People who leave -----------------------------------------------------------------------------------
delete from auth.users where id = pg_temp.uid(9);
select is((select array[c ->> 'state', c ->> 'customer', c ->> 'visit_id'] from (select pg_temp.look(19) as c) t), array['used', null, null], 'the card of an account that is gone stays used');
select pg_temp.turn_on(16, 1, 2);
update public.cafe_staff set removed_at = now() where id = pg_temp.id('f1', 2);
select is(pg_temp.use(11, 16) ->> 'status', 'not_on', 'the card of a barista who left the café stops');

-- Two phones at the same moment. Real connections, so this part is written for good and removed after --
create function pg_temp.connect(name text) returns text language sql as $$
  select extensions.dblink_connect(name, format('host=%s port=%s dbname=%s user=postgres password=postgres',
    host(coalesce(inet_server_addr(), '127.0.0.1')), coalesce(inet_server_port(), 5432), current_database()))
$$;
create function pg_temp.sign_in(name text, n integer) returns text language sql as $$
  select extensions.dblink_exec(name, format('begin; set local request.jwt.claims = %L; set local role authenticated',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')))
$$;
create function pg_temp.use_sql() returns text language sql as $$
  select format('select public.use_card(%L) ->> ''status''', pg_temp.code(100))
$$;
select pg_temp.connect('one'), pg_temp.connect('two');
select extensions.dblink_exec('one', format($$
  insert into auth.users (id, phone) values (%1$L, '923013100101'), (%2$L, '923013100102');
  insert into public.brands (id, name, card_slots, reward_text) values (%3$L, 'Race Brand', 6, '6 punches = 1 free drink');
  insert into public.cafes (id, brand_id, name, location, area, city, status)
  values (%4$L, %3$L, 'Race Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Race Area', 'Racetown', 'live');
  insert into public.cafe_staff (id, cafe_id, display_name, role) values (%5$L, %4$L, 'Barista', 'barista');
  insert into private.card_batches (id, cafe_id) values (%6$L, %4$L);
  insert into private.one_time_cards (batch_id, cafe_id, number, code_hash, drinks, staff_id, switched_on_at, works_until)
  values (%6$L, %4$L, 1, private.secret_digest(%7$L), 1, %5$L, now(), now() + interval '1 hour');
$$, pg_temp.uid(101), pg_temp.uid(102), pg_temp.id('b1', 100), pg_temp.id('c1', 100), pg_temp.id('f1', 100), pg_temp.id('ba', 100), pg_temp.code(100)));
select pg_temp.sign_in('one', 101), pg_temp.sign_in('two', 102);
select is((select s from extensions.dblink('one', pg_temp.use_sql()) t(s text)), 'recorded', 'the first phone gets the card');
select extensions.dblink_send_query('two', pg_temp.use_sql());
select pg_sleep(1);
select is(extensions.dblink_is_busy('two'), 1, 'the second waits until the first is done');
select extensions.dblink_exec('one', 'commit');
select is((select s from extensions.dblink_get_result('two') t(s text)), 'used', 'and then finds it used');
select count(*) from extensions.dblink_get_result('two') t(s text);
select extensions.dblink_exec('two', 'commit');
select is((select count(*) from public.visits where cafe_id = pg_temp.id('c1', 100)), 1::bigint, 'exactly one of them has the visit');
select extensions.dblink_exec('one', format($$
  delete from auth.users where id in (%1$L, %2$L);
  delete from public.cafes where id = %4$L;
  delete from public.brands where id = %3$L;
  delete from public.seasons where city = 'Racetown';
$$, pg_temp.uid(101), pg_temp.uid(102), pg_temp.id('b1', 100), pg_temp.id('c1', 100)));
select extensions.dblink_disconnect('one'), extensions.dblink_disconnect('two');

select * from finish();
rollback;
