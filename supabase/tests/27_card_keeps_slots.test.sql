-- A started punch card keeps its number of slots when the café changes them (CLAUDE.md, Rewards):
-- slots raised and lowered mid-card, one scan that crosses into a new card, undo in both
-- directions, redeem, add by phone, attendance with and without drinks, a chain's shared card, what
-- the customer's own reads say, and the sample world's visits.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when n is null then '{"role": "anon"}'
    else json_build_object('sub', '27000000-0000-4000-8000-' || lpad(n::text, 12, '0'), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;
create function pg_temp.keep(k text, v jsonb) returns void language sql as $$
  select set_config('caffe_test.' || k, v::text, true)
$$;
create function pg_temp.j(k text) returns jsonb language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')::jsonb
$$;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('27000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d2700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c2700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand() returns uuid language sql immutable as $$
  select 'b2700000-0000-4000-8000-000000000001'::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f2700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.ev(n integer) returns uuid language sql immutable as $$
  select ('e2700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- A code window counts once and only -1, 0 and 1 are accepted: three scans per customer.
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':'
         || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s
   where s.device_id = pg_temp.dev(n)
$$;
create function pg_temp.rec(tok text, n integer, drinks integer, step integer, e integer default null)
returns jsonb language sql as $$
  select public.staff_record_visit(tok, pg_temp.pass(n, step), drinks, pg_temp.ev(e))
$$;
create function pg_temp.undo(k text, tok text default 'tok-27-1') returns jsonb language sql as $$
  select public.staff_undo_visit(tok, (pg_temp.j(k) ->> 'visit_id')::uuid)
$$;
create function pg_temp.add(n integer, drinks integer, r integer) returns jsonb language sql as $$
  select public.staff_add_customer('tok-27-1', '+92 300 27000' || lpad(n::text, 2, '0'), drinks,
    ('a2700000-0000-4000-8000-' || lpad(r::text, 12, '0'))::uuid) -> 'result'
$$;
create function pg_temp.set_slots(n integer) returns void language sql as $$
  update public.brands set card_slots = n, reward_text = n || ' punches = 1 free drink' where id = pg_temp.brand()
$$;

-- "punches/slots" of a result's card, and of the card row itself ("-" for no number).
create function pg_temp.of(r jsonb) returns text language sql as $$
  select concat_ws('/', r -> 'card' ->> 'punches', r -> 'card' ->> 'slots')
$$;
create function pg_temp.held(n integer) returns text language sql as $$
  select coalesce((select c.punches || '/' || coalesce(c.slots::text, '-') from public.cards c
                    where c.user_id = pg_temp.uid(n) and c.brand_id = pg_temp.brand()), 'none')
$$;
-- The full cards that stand, by their slots, in the order they filled.
create function pg_temp.filled(n integer) returns integer[] language sql as $$
  select coalesce(array_agg(-p.delta order by p.id), '{}') from public.punch_ledger p
   where p.user_id = pg_temp.uid(n) and p.reason = 'card_full'
     and not exists (select 1 from public.punch_ledger u where u.reverses = p.id)
$$;
create function pg_temp.ready(n integer) returns integer language sql as $$
  select count(*)::integer from public.rewards r
   where r.user_id = pg_temp.uid(n) and r.voided_at is null and r.redeemed_at is null
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures: a chain with cafés 1 and 2. Customers 1 to 12 have the app, 21 does not.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230027000' || lpad(n::text, 2, '0') from generate_series(1, 21) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 12) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 12) n;
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan)
values (pg_temp.brand(), 'Test Chain', 6, '6 punches = 1 free drink', 20);
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), pg_temp.brand(), 'Test Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area 27', 'Lahore', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.staff(n), pg_temp.cafe(n), 'Barista ' || n, 'barista' from generate_series(1, 2) n;
insert into public.counter_devices (id, cafe_id)
select ('e7270000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(n) from generate_series(1, 2) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-27-' || n), ('e7270000-0000-4000-8000-00000000000' || n)::uuid,
       pg_temp.cafe(n), pg_temp.staff(n), now(), now() + interval '12 hours' from generate_series(1, 2) n;
insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a2700000-0000-4000-8000-000000000099', 'Slot Readers', 'slot-readers-27', 'Book circle', 'Books', 'Test Area 27', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.ev(1), 'a2700000-0000-4000-8000-000000000099', pg_temp.cafe(1), 'Evening',
        now() - interval '1 hour', now() + interval '1 hour', 40, 'confirmed');
update public.events set walk_ins = true;

select ok(not has_function_privilege('anon',
      'private.punch_card(uuid, public.brands, uuid, uuid, uuid, integer, timestamptz, text)', 'execute')
  and not has_function_privilege('authenticated',
      'private.punch_card(uuid, public.brands, uuid, uuid, uuid, integer, timestamptz, text)', 'execute'),
  'no client role can punch a card');

-- Raised mid-card, on a chain's shared card ---------------------------------------
select pg_temp.keep('r1', pg_temp.rec('tok-27-1', 1, 4, -1));
select is(pg_temp.held(1), '4/6', 'the first punch gives the card the brand''s number');
select pg_temp.set_slots(10);
select is(pg_temp.of(public.staff_scan('tok-27-1', pg_temp.pass(1, 0))), '4/6', 'raised: the scan still shows 6');
select pg_temp.keep('r2', pg_temp.rec('tok-27-2', 1, 1, 0));
select is(pg_temp.of(pg_temp.j('r2')), '5/6', 'raised: another café of the chain punches the same card of 6');
select pg_temp.keep('r3', pg_temp.rec('tok-27-1', 1, 3, 1));
select is(pg_temp.of(pg_temp.j('r3')), '2/10', 'raised: it fills at 6 and the two drinks left start a card of 10');
select is(jsonb_array_length(pg_temp.j('r3') -> 'rewards_created'), 1, 'raised: one reward');
select is(pg_temp.filled(1), array[6], 'raised: the ledger takes off the card''s own 6');

select is(pg_temp.of(pg_temp.undo('r3')), '5/6', 'undo across a full card: back to the card of 6');
select is(pg_temp.held(1) || ' ' || pg_temp.ready(1), '5/6 0', 'undo: on the row too, and the reward is gone');
select is(pg_temp.of(pg_temp.undo('r2', 'tok-27-2')), '4/6', 'undo inside a card keeps its number');
select is(pg_temp.of(pg_temp.undo('r1')), '0/10', 'undo of the first punch: an empty card shows today''s number');
select is(pg_temp.held(1), '0/-', 'undo of the first punch: the card holds no number');

-- Lowered mid-card, and a scan that fills cards of both numbers ----------------------
select pg_temp.rec('tok-27-1', 2, 8, -1);
select pg_temp.set_slots(6);
select is(pg_temp.of(public.staff_scan('tok-27-1', pg_temp.pass(2, 0))), '8/10', 'lowered: still a card of 10');
select pg_temp.keep('l1', pg_temp.rec('tok-27-1', 2, 1, 0));
select is(pg_temp.of(pg_temp.j('l1')) || ' ' || pg_temp.ready(2), '9/10 0', 'lowered: past 6 it is not full');
select pg_temp.keep('l2', pg_temp.rec('tok-27-1', 2, 14, 1));
select is(pg_temp.of(pg_temp.j('l2')), '1/6', 'lowered: 23 drinks are a card of 10, two of 6 and one punch');
select is(pg_temp.filled(2), array[10, 6, 6], 'lowered: each full card is in the ledger with its own number');
select is(jsonb_array_length(pg_temp.j('l2') -> 'rewards_created') || ' ' || pg_temp.ready(2), '3 3', 'lowered: three rewards');
select is(pg_temp.of(pg_temp.undo('l2')) || ' ' || pg_temp.ready(2), '9/10 0', 'undo over several cards: back to the first of them');

-- Exactly full --------------------------------------------------------------------
select pg_temp.keep('f1', pg_temp.rec('tok-27-1', 3, 6, -1));
select is(pg_temp.held(3), '0/-', 'full: the new card is empty and holds no number');
select pg_temp.set_slots(8);
select is(pg_temp.of(public.staff_scan('tok-27-1', pg_temp.pass(3, 0))), '0/8', 'full: the next card shows the new number');
select pg_temp.keep('f2', pg_temp.rec('tok-27-1', 3, 1, 0));
select is(pg_temp.of(pg_temp.j('f2')), '1/8', 'full: and starts with it');
select is(pg_temp.of(pg_temp.undo('f2')) || ' ' || pg_temp.held(3), '0/8 0/-', 'undo that empties the card frees its number');

select pg_temp.rec('tok-27-1', 4, 7, -1);
select pg_temp.set_slots(12);
select pg_temp.keep('f3', pg_temp.rec('tok-27-1', 4, 1, 0));
select is(pg_temp.of(pg_temp.j('f3')) || ' ' || pg_temp.ready(4), '0/12 1', 'a card of 8 fills at 8 after a rise to 12');
select is(pg_temp.of(pg_temp.undo('f3')) || ' ' || pg_temp.ready(4), '7/8 0', 'undo reopens the full card with its own 8');

-- Redeem ----------------------------------------------------------------------------
select pg_temp.set_slots(6);
select pg_temp.keep('d1', pg_temp.rec('tok-27-1', 5, 8, -1));
select pg_temp.set_slots(9);
select is(pg_temp.of(public.staff_redeem_reward('tok-27-1', pg_temp.pass(5, 0),
    (pg_temp.j('d1') -> 'rewards_created' -> 0 ->> 'id')::uuid)), '2/6', 'redeem leaves the running card and its number');

-- Add by phone (brand at 9) ----------------------------------------------------------
select is(pg_temp.of(pg_temp.add(21, 4, 1)), '4/9', 'add by phone: a new card of 9');
select pg_temp.set_slots(6);
select is(pg_temp.of(pg_temp.add(21, 6, 2)), '1/6', 'add by phone: it fills at 9 and the next is a card of 6');
select is(pg_temp.filled(21), array[9], 'add by phone: the ledger has 9');
select is(pg_temp.of(pg_temp.add(21, 6, 2)) || ' ' || pg_temp.held(21), '1/6 1/6', 'add by phone: a repeat changes nothing');

-- Attendance (brand at 6) ------------------------------------------------------------
select pg_temp.rec('tok-27-1', 6, 4, -1);
select pg_temp.rec('tok-27-1', 7, 2, -1);
select pg_temp.set_slots(12);
select pg_temp.keep('e1', pg_temp.rec('tok-27-1', 6, 3, 0, 1));
select is(pg_temp.of(pg_temp.j('e1')) || ' ' || (pg_temp.j('e1') -> 'event' ->> 'attendance'), '1/12 true',
  'attendance with drinks: the card of 6 fills and the next has 12');
select is(pg_temp.of(pg_temp.undo('e1')), '4/6', 'its undo restores the card of 6');
select is_empty($$ select 1 from public.event_attendance where user_id = pg_temp.uid(6) $$, 'and takes back the attendance');
select pg_temp.keep('e2', pg_temp.rec('tok-27-1', 7, 0, 0, 1));
select is(pg_temp.of(pg_temp.j('e2')), '2/6', 'attendance without a drink leaves the card alone');
select is(pg_temp.of(pg_temp.undo('e2')), '2/6', 'and so does its undo');

-- What the app reads (brand at 12) ----------------------------------------------------
select pg_temp.login(2);
select is((select e.punches || '/' || e.slots from public.explore_cafes('Lahore', 'Test Area 27') e where e.id = pg_temp.cafe(2)),
  '9/10', 'explore: the caller''s started card with its own number');
select is((select c.punches || '/' || c.slots from public.cards c), '9/10', 'the customer reads the number on their own card');
select throws_ok($$ update public.cards set slots = 6 $$, '42501', null, 'and cannot change it');
select pg_temp.login(3);
select is((select e.punches || '/' || e.slots from public.explore_cafes('Lahore', 'Test Area 27') e where e.id = pg_temp.cafe(1)),
  '0/12', 'explore: an empty card shows the brand''s number');
select pg_temp.login(null);
select is((select coalesce(e.punches::text, 'none') || '/' || e.slots from public.explore_cafes('Lahore', 'Test Area 27') e
    where e.id = pg_temp.cafe(1)), 'none/12', 'explore: signed out, the brand''s number');
reset role;

-- The sample world's visits go the same way --------------------------------------------
select pg_temp.set_slots(6);
create function pg_temp.sample(p_drinks integer, p_at timestamptz) returns text language plpgsql as $$
begin
  perform private.sample_visit(gen_random_uuid(), c, b, pg_temp.staff(1), pg_temp.uid(9), p_drinks, p_at)
    from public.cafes c join public.brands b on b.id = c.brand_id where c.id = pg_temp.cafe(1);
  return pg_temp.held(9);
end $$;
select is(pg_temp.sample(4, now() - interval '1 hour'), '4/6', 'sample visit: a card of 6');
select pg_temp.set_slots(10);
select is(pg_temp.sample(3, now()), '1/10', 'sample visit: it fills at 6 and the next has 10');
select is(pg_temp.filled(9), array[6], 'sample visit: the ledger has 6');

-- Every card so far -------------------------------------------------------------------
select is_empty($$ select c.user_id, c.punches, c.slots from public.cards c
   where c.brand_id = pg_temp.brand() and (c.punches <> (select sum(p.delta) from public.punch_ledger p
                                             where p.user_id = c.user_id and p.brand_id = c.brand_id)
      or (c.punches = 0) <> (c.slots is null) or c.punches >= c.slots) $$,
  'every card equals its ledger, is not full, and holds a number exactly while it has punches');
select is_empty($$ select r.id from public.rewards r where r.brand_id = pg_temp.brand() and r.voided_at is null
    and (select count(*) from public.punch_ledger p where p.reward_id = r.id and p.reason = 'card_full') <> 1 $$,
  'one full card for each reward');

-- A card row with punches and no number, which no function writes, counts as the brand's.
insert into public.cards (user_id, brand_id, punches) values (pg_temp.uid(10), pg_temp.brand(), 3);
select is(pg_temp.of(pg_temp.rec('tok-27-1', 10, 1, 0)) || ' ' || pg_temp.held(10), '4/10 4/10',
  'a card without a number takes the brand''s at its next punch');
select throws_ok($$ update public.cards set slots = 13 where user_id = pg_temp.uid(10) $$, '23514', null, 'slots stay between 6 and 12');

select * from finish();
rollback;
