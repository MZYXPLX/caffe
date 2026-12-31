-- The event perk at the scan: every drink of the scan that marks someone at an event with a double
-- punch is punched twice. Perk on and off, not marked, 0 drinks, a card that fills in the middle
-- with another number of slots, undo, a repeat, XP and limits by drinks, who reads the perk, and the
-- owner's numbers.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when n is null then '{"role": "anon"}'
    else json_build_object('sub', '29000000-0000-4000-8000-' || lpad(n::text, 12, '0'), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;
create function pg_temp.keep(k text, v jsonb) returns void language sql as $$
  select set_config('caffe_test.' || k, v::text, true)
$$;
create function pg_temp.j(k text) returns jsonb language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')::jsonb
$$;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('29000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d2900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c2900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand() returns uuid language sql immutable as $$
  select 'b2900000-0000-4000-8000-000000000001'::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f2900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.ev(n integer) returns uuid language sql immutable as $$
  select ('e2900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.undo(k text, tok text default 'tok-29-1') returns jsonb language sql as $$
  select public.staff_undo_visit(tok, (pg_temp.j(k) ->> 'visit_id')::uuid)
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

-- What a result added: "drinks punches bonus".
create function pg_temp.added(r jsonb) returns text language sql as $$
  select concat_ws(' ', r ->> 'drinks', r ->> 'punches_added', coalesce(r -> 'event' ->> 'bonus_punches', '-'))
$$;
-- The ledger rows of a kept result's visit, "reason delta", in the order written.
create function pg_temp.rows(k text) returns text language sql as $$
  select coalesce(string_agg(p.reason || ' ' || p.delta, ', ' order by p.id), 'none')
    from public.punch_ledger p where p.visit_id = (pg_temp.j(k) ->> 'visit_id')::uuid
$$;
create function pg_temp.scan_perk(n integer, e integer) returns text language sql as $$
  select x ->> 'perk' from jsonb_array_elements(public.staff_scan('tok-29-1', pg_temp.pass(n, 1)) -> 'events') x
   where x ->> 'id' = pg_temp.ev(e)::text
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures: a chain with cafés 1 and 2; café 1's owner is 20, 21 organises. Customers 1 to 13.
-- Events at café 1: 1 is on, double punch; 2 is on, no perk; 3 starts in 20 minutes; 4 was set a perk
-- by café 1 and has moved to café 2.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230029000' || lpad(n::text, 2, '0') from generate_series(1, 21) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 13) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 13) n;
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan)
values (pg_temp.brand(), 'Perk Chain', 6, '6 punches = 1 free drink', 20);
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), pg_temp.brand(), 'Test Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area 29', 'Lahore', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id, created_at) values
  (pg_temp.staff(1), pg_temp.cafe(1), 'Barista 1', 'barista', null, now()),
  (pg_temp.staff(2), pg_temp.cafe(2), 'Barista 2', 'barista', null, now()),
  (pg_temp.staff(20), pg_temp.cafe(1), 'Boss', 'owner', pg_temp.uid(20), now());
insert into public.counter_devices (id, cafe_id)
select ('e7290000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(n) from generate_series(1, 2) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-29-' || n), ('e7290000-0000-4000-8000-00000000000' || n)::uuid,
       pg_temp.cafe(n), pg_temp.staff(n), now(), now() + interval '12 hours' from generate_series(1, 2) n;
insert into public.communities (id, name, slug, kind, tag, area, often) values
  ('a2900000-0000-4000-8000-000000000099', 'Perk Readers', 'perk-readers-29', 'Book circle', 'Books', 'Test Area 29', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  ('a2900000-0000-4000-8000-000000000099', pg_temp.uid(21), 'organiser', 'Organiser');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.ev(n), 'a2900000-0000-4000-8000-000000000099', pg_temp.cafe(c), 'Evening ' || n,
       now() + s, now() + interval '2 hours', 40, 'confirmed'
  from (values (1, 1, interval '-1 hour'), (2, 1, interval '-1 hour'), (3, 1, interval '20 minutes'),
               (4, 2, interval '-1 hour')) t(n, c, s);
update public.events set walk_ins = true;
insert into private.event_perks (event_id, cafe_id, perk) values
  (pg_temp.ev(1), pg_temp.cafe(1), 'double_punch'), (pg_temp.ev(4), pg_temp.cafe(1), 'double_punch');

-- Who reads it ------------------------------------------------------------------------
select pg_temp.login(1);
select results_eq($$ select e ->> 'title', e ->> 'perk'
    from jsonb_array_elements(public.community_events('a2900000-0000-4000-8000-000000000099')) e order by 1 $$,
  $$ values ('Evening 1', 'double_punch'), ('Evening 2', 'none'), ('Evening 3', 'none'), ('Evening 4', 'none') $$,
  'a customer reads the perk; one set by a café the event has left is none');
select pg_temp.login(21);
select is((select string_agg(x ->> 'perk', ',' order by x ->> 'title')
             from jsonb_array_elements(public.organiser_events('a2900000-0000-4000-8000-000000000099')) x),
  'double_punch,none,none,none', 'the organiser reads it on their events');
reset role;
select ok(not has_function_privilege('anon', 'public.perk(public.events)', 'execute'), 'nobody reads it signed out');
select is(pg_temp.scan_perk(1, 1) || ' ' || pg_temp.scan_perk(1, 2), 'double_punch none', 'the counter reads it with each event on now');

-- Perk on -----------------------------------------------------------------------------
select pg_temp.keep('a1', pg_temp.rec('tok-29-1', 1, 2, -1, 1));
select is(pg_temp.added(pg_temp.j('a1')) || ' ' || pg_temp.of(pg_temp.j('a1')), '2 4 2 4/6', '2 drinks at the event are 4 punches');
select is(pg_temp.rows('a1'), 'visit 2, event_perk 2', 'the ledger keeps the perk''s punches on their own row');
select is(pg_temp.j('a1') -> 'xp', '{"drinks": 20, "first_visit": 40, "event": 30}'::jsonb, 'XP is per drink, not doubled');
select is((select t.xp from public.season_totals t where t.user_id = pg_temp.uid(1)), 90, 'nor in the season''s total');
select is(pg_temp.rec('tok-29-1', 1, 2, -1, 1), pg_temp.j('a1') || '{"repeat": true}', 'the same code again: the first result');
select is(pg_temp.held(1) || ' ' || pg_temp.rows('a1'), '4/6 visit 2, event_perk 2', 'and nothing more is punched');
select pg_temp.keep('a2', pg_temp.rec('tok-29-1', 1, 1, 0, 1));
select is(pg_temp.added(pg_temp.j('a2')) || ' ' || pg_temp.of(pg_temp.j('a2')), '1 1 0 5/6', 'a later scan at the event is an ordinary visit');

-- Undo
select is(pg_temp.undo('a2') ->> 'punches_removed', '1', 'undo of the later visit takes 1');
select pg_temp.keep('u1', pg_temp.undo('a1'));
select is((pg_temp.j('u1') ->> 'punches_removed') || ' ' || pg_temp.of(pg_temp.j('u1')) || ' ' || pg_temp.held(1), '4 0/6 0/-',
  'undo of the check-in takes the perk''s punches too');
select is(pg_temp.rows('a1'), 'visit 2, event_perk 2, undo -2, undo -2', 'each row is reversed');
select is(pg_temp.added(pg_temp.rec('tok-29-1', 1, 1, 1, 1)) || ' ' || pg_temp.held(1), '1 2 1 2/6',
  'checked in again after the undo: the perk again');

-- Perk off, not marked, no drinks -------------------------------------------------------
select pg_temp.keep('b1', pg_temp.rec('tok-29-1', 2, 2, -1, 2));
select is(pg_temp.added(pg_temp.j('b1')) || ' ' || pg_temp.rows('b1'), '2 2 0 visit 2', 'an event with no perk: one punch per drink');
select pg_temp.keep('b2', pg_temp.rec('tok-29-1', 3, 2, -1));
select is(pg_temp.added(pg_temp.j('b2')) || ' ' || pg_temp.rows('b2'), '2 2 - visit 2', 'not checked in while the event is on: one punch per drink');
select pg_temp.keep('b3', pg_temp.rec('tok-29-2', 4, 2, -1, 4));
select is(pg_temp.added(pg_temp.j('b3')), '2 2 0', 'the event has moved: the new café gives nothing yet');
select pg_temp.keep('b4', pg_temp.rec('tok-29-1', 5, 0, -1, 1));
select is(pg_temp.added(pg_temp.j('b4')) || ' ' || pg_temp.rows('b4') || ' ' || pg_temp.held(5), '0 0 0 none none',
  'checked in with no drink: no punches and no card');
select is(pg_temp.undo('b4') ->> 'punches_removed', '0', 'and its undo takes none');

-- The owner sets it before the start --------------------------------------------------------
select pg_temp.login(20);
select is(public.owner_set_event_perk(pg_temp.ev(3), 'double_punch'), 'double_punch', 'the owner gives a double punch');
reset role;
select is(pg_temp.added(pg_temp.rec('tok-29-1', 6, 1, -1, 3)), '1 2 1', 'and the next check-in has it');

-- A card that fills in the middle ------------------------------------------------------------
select pg_temp.rec('tok-29-1', 7, 4, -1);
select pg_temp.set_slots(8);
select is(pg_temp.of(public.staff_scan('tok-29-1', pg_temp.pass(7, 0))) || ' ' ||
    (public.staff_scan('tok-29-1', pg_temp.pass(7, 0)) ->> 'new_card_slots'), '4/6 8',
  'the scan shows the card''s own slots and those of the next card');
select pg_temp.keep('c1', pg_temp.rec('tok-29-1', 7, 3, 0, 1));
select is(pg_temp.added(pg_temp.j('c1')) || ' ' || pg_temp.of(pg_temp.j('c1')) || ' ' || pg_temp.ready(7), '3 6 3 4/8 1',
  '4 punches and 6 more: the card of 6 is full and the next card of 8 has 4');
select is(pg_temp.j('c1') #>> '{rewards_created,0,slots}', '6', 'the answer says how many slots the full card had');
select is(pg_temp.rows('c1'), 'visit 3, event_perk 3, card_full -6', 'the ledger adds both before the full card');
select is(pg_temp.of(pg_temp.undo('c1')) || ' ' || pg_temp.held(7) || ' ' || pg_temp.ready(7), '4/6 4/6 0', 'undo gives the card of 6 back');

-- Limits and the flag go by drinks ------------------------------------------------------------
select pg_temp.set_slots(6);
select pg_temp.keep('d1', pg_temp.rec('tok-29-1', 8, 6, -1, 1));
select is(pg_temp.added(pg_temp.j('d1')) || ' ' || pg_temp.held(8) || ' ' || pg_temp.ready(8), '6 12 6 0/- 2', '6 drinks fill two cards of 6');
select is_empty($$ select 1 from public.flags f where f.user_id = pg_temp.uid(8) $$, '12 punches from 6 drinks raise no flag');
select is(pg_temp.rec('tok-29-1', 9, 21, -1, 1) ->> 'status', 'too_many_drinks', '21 drinks are too many');
select pg_temp.keep('d2', pg_temp.rec('tok-29-1', 9, 20, -1, 1));
select is(pg_temp.added(pg_temp.j('d2')) || ' ' || pg_temp.held(9) || ' ' || pg_temp.ready(9), '20 40 20 4/6 6', '20 drinks are allowed: 40 punches');
select is((select f.detail ->> 'drinks' from public.flags f where f.user_id = pg_temp.uid(9)), '20', 'and the flag counts drinks');
select is(pg_temp.j('d2') -> 'xp' ->> 'drinks', '30', 'and the day''s 3 drinks earn XP');
select is(pg_temp.of(pg_temp.undo('d2')) || ' ' || pg_temp.ready(9), '0/6 0', 'undo over many cards');

-- The owner's numbers (yesterday's visits, written as the sample world writes them) --------------
create function pg_temp.past(n integer, p_drinks integer, e integer) returns void language sql as $$
  select private.sample_visit(gen_random_uuid(), c, b, pg_temp.staff(1), pg_temp.uid(n), p_drinks,
                              now() - interval '1 day', pg_temp.ev(e))
    from public.cafes c join public.brands b on b.id = c.brand_id where c.id = pg_temp.cafe(1)
$$;
select pg_temp.past(12, 2, 1);
select pg_temp.past(13, 1, 2);
select pg_temp.login(20);
select is((select jsonb_build_array(w #> '{visits,now}', w #> '{punches,now}', w #> '{new_cards,now}')
             from (select public.owner_cafe(pg_temp.cafe(1)) -> 'week' as w) t), '[2, 5, 2]'::jsonb,
  'the week: 2 visits, 4 punches with the perk and 1 without, 2 new cards');
reset role;

-- Every card so far -------------------------------------------------------------------------------
select is_empty($$ select c.user_id, c.punches, c.slots from public.cards c
   where c.brand_id = pg_temp.brand() and (c.punches <> (select sum(p.delta) from public.punch_ledger p
                                             where p.user_id = c.user_id and p.brand_id = c.brand_id)
      or (c.punches = 0) <> (c.slots is null) or c.punches >= c.slots) $$,
  'every card equals its ledger and is not full');
select is_empty($$ select v.id from public.visits v where v.cafe_id = pg_temp.cafe(1) and
    v.drinks <> (select coalesce(sum(p.delta), 0) from public.punch_ledger p where p.visit_id = v.id and p.reason = 'visit') $$,
  'the visit rows of the ledger are the drinks');
select throws_ok($$ insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason)
    values (pg_temp.uid(1), pg_temp.brand(), pg_temp.cafe(1), 1, 'event_perk') $$, '23514', null, 'a perk''s punches belong to a visit');

select * from finish();
rollback;
