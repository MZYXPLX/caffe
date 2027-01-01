-- The double punch after the door (20270302100000_counter_double_punch.sql): the counter chooses no event and checks
-- nobody in. The server finds it by itself: the café gives it at an event that is on, the guest's ticket was scanned
-- there, and the first 3 of their drinks count double, over as many orders as it takes. Two orders at one moment are
-- in 306. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b3050000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- An order as the counter records it, without the pass, which counts once in 30 seconds.
create sequence pg_temp.windows start 9000;
create function pg_temp.visit(p_n integer, p_cafe integer, p_drinks integer) returns jsonb language plpgsql as $$
declare
  c public.cafes;
  b public.brands;
  r jsonb;
begin
  select * into c from public.cafes where id = pg_temp.uid(200 + p_cafe);
  select * into b from public.brands where id = c.brand_id;
  r := private.record_visit_core(c, b, pg_temp.uid(300 + p_cafe), pg_temp.uid(p_n), 'pass', null, nextval('pg_temp.windows'), p_drinks);
  insert into private.visit_results (visit_id, result) values ((r ->> 'visit_id')::uuid, r);
  return r;
end $$;
-- What an order added: "drinks punches", then "+doubled" and the event when some counted double.
create function pg_temp.added(r jsonb) returns text language sql as $$
  select concat_ws(' ', r ->> 'drinks', r ->> 'punches_added', '+' || (r -> 'event' ->> 'doubled'), r -> 'event' ->> 'title')
$$;
create function pg_temp.order(p_n integer, p_cafe integer, p_drinks integer) returns text language sql as $$
  select pg_temp.added(pg_temp.visit(p_n, p_cafe, p_drinks))
$$;
create function pg_temp.undo(r jsonb, p_cafe integer default 1) returns jsonb language sql as $$
  select public.staff_undo_visit('tok-305-' || p_cafe, (r ->> 'visit_id')::uuid)
$$;
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || pg_temp.uid(2000 + n) || ':' || private.totp_code(decode(repeat('ab', 20), 'hex'), private.code_window(now()) + step)
$$;
-- The host scans the ticket of a guest, or marks them by hand.
create function pg_temp.here(n integer, e integer, p_how text default 'scan') returns void language sql as $$
  insert into public.event_attendance (event_id, user_id, how, set_by) values (pg_temp.uid(500 + e), pg_temp.uid(n), p_how, pg_temp.uid(50))
$$;
-- What the barista reads: the event and how many drinks still count double.
create function pg_temp.reads(n integer, p_cafe integer default 1, step integer default 1) returns text language sql as $$
  select coalesce((r -> 'event' ->> 'title') || ' ' || (r -> 'event' ->> 'doubled_left'), 'nothing')
    from public.staff_scan('tok-305-' || p_cafe, pg_temp.pass(n, step)) r
$$;
create function pg_temp.card(n integer) returns text language sql as $$
  select coalesce((select c.punches::text from public.cards c where c.user_id = pg_temp.uid(n) and c.brand_id = pg_temp.uid(101)), 'none')
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- Fixtures: a chain with cafés 1, 2 and 4, and café 3, which has no card any more. 50 hosts, 51 owns café 1. Guests 1 to 30.
insert into auth.users (id, phone) select pg_temp.uid(n), '92303050' || lpad(n::text, 4, '0') from generate_series(1, 51) n;
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u where u.id::text like 'b3050000%';
insert into public.devices (id, user_id, platform) select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android' from generate_series(1, 30) n;
insert into private.device_secrets (device_id, totp_secret) select pg_temp.uid(2000 + n), decode(repeat('ab', 20), 'hex') from generate_series(1, 30) n;
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  (pg_temp.uid(101), 'Double Chain', 12, '12 punches = 1 free drink', 20), (pg_temp.uid(102), 'No Card House', 6, '6 punches = 1 free drink', 20);
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.uid(200 + n), pg_temp.uid(case n when 3 then 102 else 101 end), 'Double Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area 305', 'Lahore', 'live' from generate_series(1, 4) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id)
select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista ' || n, 'barista'::public.staff_role, null::uuid from generate_series(1, 4) n
union all select pg_temp.uid(350), pg_temp.uid(201), 'Owner', 'owner'::public.staff_role, pg_temp.uid(51);
insert into public.counter_devices (id, cafe_id) select pg_temp.uid(400 + n), pg_temp.uid(200 + n) from generate_series(1, 4) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-305-' || n), pg_temp.uid(400 + n), pg_temp.uid(200 + n), pg_temp.uid(300 + n), now(), now() + interval '12 hours'
  from generate_series(1, 4) n;
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.uid(600), 'Double Readers', 'double-readers-305', 'Book circle', 'Books', 'Test Area 305', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.uid(600), pg_temp.uid(50), 'organiser', 'Host');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.uid(500 + t.n), pg_temp.uid(600), pg_temp.uid(200 + t.c), t.title, t.starts, t.ends, 40, 'confirmed', t.who
  from (values (1, 1, 'On', now() - interval '1 hour', now() + interval '1 hour', 'open'),
               (2, 1, 'Plain', now() - interval '1 hour', now() + interval '1 hour', 'open'),
               (3, 1, 'Soon', now() + interval '20 minutes', now() + interval '2 hours', 'open'),
               (4, 1, 'Over', now() - interval '3 hours', now(), 'open'),
               -- It began before midnight in Lahore and goes on.
               (5, 2, 'Late', private.lahore_midnight() - interval '1 day' - interval '1 hour', now() + interval '1 hour', 'open'),
               (6, 4, 'First', now() - interval '1 hour', now() + interval '1 hour', 'open'),
               (7, 4, 'Second', now() - interval '1 hour', now() + interval '2 hours', 'open'),
               (8, 3, 'No card', now() - interval '1 hour', now() + interval '1 hour', 'open'),
               (9, 1, 'Cancelled', now() - interval '1 hour', now() + interval '1 hour', 'open'),
               (10, 1, 'Women', now() - interval '1 hour', now() + interval '1 hour', 'women')) t(n, c, title, starts, ends, who);
insert into private.event_perks (event_id, cafe_id, perk)
select e.id, e.cafe_id, 'double_punch' from public.events e where e.community_id = pg_temp.uid(600) and e.title <> 'Plain';
update public.events set status = 'cancelled' where id = pg_temp.uid(509);
-- A café gives a double punch only with a card. This one has given its card up since.
update public.cafes set has_card = false where id = pg_temp.uid(203);

-- The counter chooses nothing ------------------------------------------------------------------------------------
select hasnt_function('public', 'staff_record_visit', array['text', 'text', 'integer', 'uuid'], 'the form with an event is gone');
select hasnt_function('public', 'event_check_in', array['uuid'], 'and what a guest read of it');
select throws_ok($$ select public.staff_record_visit('tok-305-1', pg_temp.pass(1, -1), 0) $$, '22023', 'drinks must be at least 1', 'an order has a drink');
select is(public.staff_scan('tok-305-1', pg_temp.pass(1, -1)) ? 'events', false, 'the scan lists no events');
select is(public.staff_scan('tok-305-1', pg_temp.pass(1, -1)) -> 'event', 'null'::jsonb, 'and says null for somebody who is not at one');

-- A drink before the host's scan, and after it ---------------------------------------------------------------------
select is(pg_temp.added(public.staff_record_visit('tok-305-1', pg_temp.pass(1, -1), 1)), '1 1', 'before the host scans the ticket: one punch');
select pg_temp.here(1, 1);
select is(public.staff_scan('tok-305-1', pg_temp.pass(1, 0)) -> 'event', jsonb_build_object('id', pg_temp.uid(501), 'title', 'On',
    'community_id', pg_temp.uid(600), 'community_name', 'Double Readers', 'kind', 'Book circle', 'mark', null, 'doubled_left', 3),
  'after it the barista reads the event, whose it is, and 3 drinks');
create temporary table first_order as select public.staff_record_visit('tok-305-1', pg_temp.pass(1, 0), 1) as r;
select is(r -> 'event', '{"title": "On", "doubled": 1, "bonus_punches": 1}'::jsonb, 'a drink after it: 2 punches') from first_order;
select is(public.staff_record_visit('tok-305-1', pg_temp.pass(1, 0), 1), r || '{"repeat": true}', 'the same code again: the first answer') from first_order;
select is(pg_temp.card(1), '3', 'the punch of before did not change');
select is(pg_temp.reads(1), 'On 2', '2 drinks are left');
select is((select x.r - 'visit_id' - 'card' - 'rewards_created' - 'customer' - 'challenges' from first_order x),
  '{"status": "recorded", "repeat": false, "drinks": 1, "punches_added": 2, "xp_added": 10, "xp": {"drinks": 10, "first_visit": 0}}'::jsonb
    || '{"event": {"title": "On", "doubled": 1, "bonus_punches": 1}}', 'XP is for the drink alone');
select is_empty($$ select 1 from public.xp_ledger x where x.user_id = pg_temp.uid(1) and x.source = 'event' $$, 'the event gives none');

-- The first 3 drinks ------------------------------------------------------------------------------------------------
select pg_temp.here(2, 1);
select is(pg_temp.order(2, 1, 5), '5 8 +3 On', '5 drinks at once are 8 punches');
select is(pg_temp.reads(2), 'nothing', 'none left: a normal scan');
select is(pg_temp.order(2, 1, 2), '2 2', 'and one punch for each drink');

select pg_temp.here(3, 1);
select is(pg_temp.order(3, 1, 2) || ', ' || pg_temp.reads(3) || ', ' || pg_temp.order(3, 1, 2) || ', ' || pg_temp.reads(3),
  '2 4 +2 On, On 1, 2 3 +1 On, nothing', '2 and then 2: 3 doubled in all');
select is(pg_temp.card(3), '7', 'the card has them');

-- An undo gives the drinks back and leaves who was there ----------------------------------------------------------------
select pg_temp.here(4, 1);
select pg_temp.visit(4, 1, 1);
create temporary table to_undo as select pg_temp.visit(4, 1, 4) as r;
select is(pg_temp.added(r) || ', ' || pg_temp.reads(4), '4 6 +2 On, nothing', 'all 3 are used') from to_undo;
create temporary table undone as select pg_temp.undo(r) as u from to_undo;
select is((u ->> 'status') || ' ' || (u ->> 'punches_removed') || ' ' || (u ? 'event')::text, 'undone 6 false', 'the undo takes the order''s 6 punches and says nothing of the event') from undone;
select is(pg_temp.reads(4) || ', ' || pg_temp.card(4), 'On 2, 2', 'its 2 drinks count double again');
select is((select a.how from public.event_attendance a where a.user_id = pg_temp.uid(4)), 'scan', 'the guest was at the event all the same');
select is(pg_temp.order(4, 1, 3), '3 5 +2 On', 'and the next order has them');

-- No double punch ---------------------------------------------------------------------------------------------------------
select pg_temp.here(5, 1, 'hand');
select is(pg_temp.reads(5) || ', ' || pg_temp.order(5, 1, 2), 'nothing, 2 2', 'marked by hand: none');
select is(pg_temp.reads(6) || ', ' || pg_temp.order(6, 1, 2), 'nothing, 2 2', 'not recorded: none');
select pg_temp.here(7, 2);
select is(pg_temp.reads(7) || ', ' || pg_temp.order(7, 1, 2), 'nothing, 2 2', 'an event the café gives none at');
select pg_temp.here(8, 4);
select is(pg_temp.reads(8) || ', ' || pg_temp.order(8, 1, 2), 'nothing, 2 2', 'at the minute the event ends it is over');
select pg_temp.here(9, 9);
select is(pg_temp.reads(9) || ', ' || pg_temp.order(9, 1, 2), 'nothing, 2 2', 'a cancelled event');
select pg_temp.here(10, 1);
select is(pg_temp.reads(10, 2) || ', ' || pg_temp.order(10, 2, 2), 'nothing, 2 2', 'at another café of the brand');
select is(pg_temp.reads(10), 'On 3', 'and those at the event''s café are not used up by it');
select pg_temp.here(11, 8);
select is((select count(*) from private.double_punch(pg_temp.uid(11), pg_temp.uid(203))), 0::bigint, 'a café without a card has nothing to double');
update public.events set cafe_id = pg_temp.uid(202) where id = pg_temp.uid(503);
select pg_temp.here(12, 3);
select is(pg_temp.reads(12, 2), 'nothing', 'what the last café gave does not move with the event');
update public.events set cafe_id = pg_temp.uid(201) where id = pg_temp.uid(503);
select is(pg_temp.reads(12), 'Soon 3', 'let in before the start: from then on');
select pg_temp.here(13, 10);
select is(pg_temp.reads(13), 'Women 3', 'an event for women: whoever was scanned is on its list, so it is named');

-- Past midnight -----------------------------------------------------------------------------------------------------------
select pg_temp.here(14, 5);
create temporary table before_midnight as select pg_temp.visit(14, 2, 2) as r;
update public.visits v set created_at = private.lahore_midnight() - interval '1 day' - interval '10 minutes'
  from before_midnight b where v.id = (b.r ->> 'visit_id')::uuid;
select is(pg_temp.reads(14, 2) || ', ' || pg_temp.order(14, 2, 2), 'Late 1, 2 3 +1 Late', 'after midnight the 3 do not begin again');

-- Two events at one café ---------------------------------------------------------------------------------------------------
select pg_temp.here(15, 6);
select pg_temp.here(15, 7);
select is(pg_temp.order(15, 4, 2) || ', ' || pg_temp.reads(15, 4), '2 4 +2 First, First 1', 'at two events at once: the one that ends first');
select is(pg_temp.order(15, 4, 2) || ', ' || pg_temp.reads(15, 4), '2 3 +1 First, Second 3', 'one order uses one event, then the other begins');
select is(pg_temp.order(15, 4, 4) || ', ' || pg_temp.reads(15, 4), '4 7 +3 Second, nothing', 'each has its own 3');
select pg_temp.here(16, 7);
select is(pg_temp.reads(16, 4), 'Second 3', 'and whoever is at one only reads that one');

-- A shared order adds up ------------------------------------------------------------------------------------------------------
insert into private.friends (person_a, person_b) values (pg_temp.uid(17), pg_temp.uid(18));
select pg_temp.here(17, 1);
create temporary table shared as select pg_temp.visit(17, 1, 5) as r;
grant select on shared to authenticated;
select pg_temp.login(17);
select is(public.my_shareable_orders() #>> '{0,can_share}', '5', 'one punch for each drink can be shared; the second ones stay with who was there');
select is((select public.share_punches((r ->> 'visit_id')::uuid, jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(18), 'punches', 4)),
    '{}', gen_random_uuid()) ->> 'punches' from shared), '4', 'of an order of 5, which gave 8 punches, 4 go to a friend');
reset role;
select is(pg_temp.card(17) || ' ' || pg_temp.card(18), '4 4', '4 for the friend, 4 stay');
select is(pg_temp.reads(17) || ', ' || pg_temp.reads(18), 'nothing, nothing', 'the drinks stay used, and the friend gets no double punch with them');
create temporary table shared_undone as select pg_temp.undo(r) as u from shared;
select is((u ->> 'punches_removed') || ' ' || (u ->> 'shared_back') || ' ' || pg_temp.card(17) || ' ' || pg_temp.card(18), '8 4 0 none', 'the undo takes all 8 back') from shared_undone;
select is(pg_temp.reads(17), 'On 3', 'and gives the 3 drinks back');

-- Everything written holds together ----------------------------------------------------------------------------------------------
select is_empty($$ select c.user_id from public.cards c where c.brand_id = pg_temp.uid(101)
    and c.punches <> (select sum(p.delta) from public.punch_ledger p where p.user_id = c.user_id and p.brand_id = c.brand_id) $$, 'every card is its ledger');
select is_empty($$ select v.user_id, v.event_id from public.visits v join public.punch_ledger p on p.visit_id = v.id and p.reason = 'event_perk'
   where v.cafe_id in (select pg_temp.uid(200 + n) from generate_series(1, 4) n) and v.undone_at is null
   group by 1, 2 having sum(p.delta) > 3 or v.event_id is null $$, 'nobody has more than 3 at an event, and each belongs to one');
select is_empty($$ select 1 from public.visits v where v.event_id is not null and v.cafe_id = pg_temp.uid(201)
    and not exists (select 1 from public.punch_ledger p where p.visit_id = v.id and p.reason = 'event_perk') $$, 'an order names the event only when it used its double punch');
-- Who came is the server's to write and nobody's to read: a row would say which event it is.
select pg_temp.login(1);
select is((select count(*) from public.event_attendance), 0::bigint, 'a guest reads no row, not even their own');
select throws_ok($$ insert into public.event_attendance (event_id, user_id) values (pg_temp.uid(502), pg_temp.uid(1)) $$, '42501', null, 'nor adds one');
select throws_ok($$ delete from public.event_attendance $$, '42501', null, 'nor takes one away');
reset role;
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f)
  from unnest(array['anon', 'authenticated']) r, unnest(array['private.double_punch(uuid, uuid)', 'private.doubled_left(uuid, uuid)']) f;

select * from finish();
rollback;
