-- M3 step 2: staff_redeem_reward and staff_undo_visit.
-- Redeem at another café of the brand, the code not used up, every refusal; undo of a plain
-- visit and of a card overflow of several rewards, the customer put back exactly (card, rewards,
-- season total and when it was reached), the daily XP caps and the first-visit bonus after an
-- undo, the code window staying used, the 10 minute limit, every refusal, and the ledgers
-- staying append-only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(70);

create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
end $$;

create function pg_temp.put(k text, v text) returns void language sql as $$
  select set_config('caffe_test.' || k, coalesce(v, ''), true)
$$;
create function pg_temp.got(k text) returns text language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')
$$;
create function pg_temp.keep(k text, v jsonb) returns void language sql as $$
  select set_config('caffe_test.' || k, v::text, true)
$$;
create function pg_temp.j(k text) returns jsonb language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')::jsonb
$$;
create function pg_temp.vid(k text) returns uuid language sql as $$
  select (pg_temp.j(k) ->> 'visit_id')::uuid
$$;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('74000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

create function pg_temp.pass(n integer, step integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':'
         || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s
   where s.device_id = pg_temp.dev(n)
$$;
create function pg_temp.scan(tok text, n integer, step integer default 0) returns jsonb language sql as $$
  select public.staff_scan(tok, pg_temp.pass(n, step))
$$;
create function pg_temp.rec(tok text, n integer, drinks integer, step integer default 0)
returns jsonb language sql as $$
  select public.staff_record_visit(tok, pg_temp.pass(n, step), drinks)
$$;
create function pg_temp.redeem(tok text, n integer, reward uuid, step integer default 0)
returns jsonb language sql as $$
  select public.staff_redeem_reward(tok, pg_temp.pass(n, step), reward)
$$;
create function pg_temp.undo(tok text, visit uuid) returns jsonb language sql as $$
  select public.staff_undo_visit(tok, visit)
$$;

-- Everything but redeemed rewards, then with them.
create function pg_temp.counts_core() returns text language sql as $$
  select concat_ws(',',
    (select count(*) from public.visits), (select count(*) from public.visits where undone_at is not null),
    (select count(*) from public.cards), (select coalesce(sum(punches), 0) from public.cards),
    (select count(*) from public.punch_ledger), (select count(*) from public.xp_ledger),
    (select count(*) from public.rewards), (select count(*) from public.rewards where voided_at is not null),
    (select count(*) from public.season_totals), (select coalesce(sum(xp), 0) from public.season_totals),
    (select count(*) from public.flags))
$$;
create function pg_temp.counts() returns text language sql as $$
  select pg_temp.counts_core() || ',' || (select count(*) from public.rewards where redeemed_at is not null)
$$;
create function pg_temp.card(n integer, b integer default 1) returns jsonb language sql as $$
  select private.card_state(pg_temp.uid(n), pg_temp.brand(b))
$$;
create function pg_temp.total(n integer) returns text language sql as $$
  select coalesce((select t.xp || '@' || t.reached_at from public.season_totals t
                    where t.user_id = pg_temp.uid(n)), 'none')
$$;
create function pg_temp.month_start() returns timestamptz language sql stable as $$
  select date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- Customers 1 to 30, each with one phone. Brand 1 is a chain (cafés 1 and 2, 6 slots); brand 2
-- has café 3. Baristas: Bilal at café 1, Kamran at café 2, Zoya at café 3.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230074000' || lpad(n::text, 2, '0') from generate_series(1, 30) n;
update public.users set display_name = 'Sara Khan' where id = pg_temp.uid(1);

insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 30) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 30) n;

insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  (pg_temp.brand(1), 'Chain Brand', 6, '6 punches = 1 free drink', 20),
  (pg_temp.brand(2), 'Small Brand', 8, '8 punches = 1 free drink', 20);

insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.cafe(1), pg_temp.brand(1), 'Chain Gulberg',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live'),
  (true, pg_temp.cafe(2), pg_temp.brand(1), 'Chain DHA',
   extensions.st_point(74.40, 31.46, 4326)::extensions.geography, 'DHA Phase 5', 'Lahore', 'live'),
  (true, pg_temp.cafe(3), pg_temp.brand(2), 'Small Café',
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live');

insert into public.cafe_staff (id, cafe_id, display_name, role) values
  (pg_temp.staff(1), pg_temp.cafe(1), 'Bilal', 'barista'),
  (pg_temp.staff(5), pg_temp.cafe(2), 'Kamran', 'barista'),
  (pg_temp.staff(7), pg_temp.cafe(3), 'Zoya', 'barista');

insert into public.counter_devices (id, cafe_id) values
  ('e7400000-0000-4000-8000-000000000001', pg_temp.cafe(1)),
  ('e7400000-0000-4000-8000-000000000002', pg_temp.cafe(2)),
  ('e7400000-0000-4000-8000-000000000003', pg_temp.cafe(3));

insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-a1'), 'e7400000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-a2'), 'e7400000-0000-4000-8000-000000000002', pg_temp.cafe(2), pg_temp.staff(5), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-b1'), 'e7400000-0000-4000-8000-000000000003', pg_temp.cafe(3), pg_temp.staff(7), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-expired'), 'e7400000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now() - interval '13 hours', now() - interval '1 hour');

-- Customer 4: a reward that expired yesterday and one that expires right now.
insert into public.rewards (id, user_id, brand_id, cafe_id, reward_text, created_at, expires_at) values
  ('a7400000-0000-4000-8000-000000000041', pg_temp.uid(4), pg_temp.brand(1), pg_temp.cafe(1), 'Old',
   now() - interval '100 days', now() - interval '1 day'),
  ('a7400000-0000-4000-8000-000000000042', pg_temp.uid(4), pg_temp.brand(1), pg_temp.cafe(1), 'Old',
   now() - interval '90 days', now());

-- Customer 8: 70 XP this season from an earlier visit at café 3, reached an hour ago (or at the
-- start of the month, if that is later).
insert into public.visits (id, user_id, cafe_id, staff_id, device_id, drinks, code_window, created_at) values
  ('a7400000-0000-4000-8000-000000000081', pg_temp.uid(8), pg_temp.cafe(3), pg_temp.staff(7), pg_temp.dev(8), 3, 2001,
   greatest(pg_temp.month_start(), now() - interval '1 hour'));
insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at) values
  (pg_temp.uid(8), private.season_for('Lahore', now()), 'Lahore', 30, 'visit', 'a7400000-0000-4000-8000-000000000081',
   pg_temp.cafe(3), 'a7400000-0000-4000-8000-000000000081', greatest(pg_temp.month_start(), now() - interval '1 hour')),
  (pg_temp.uid(8), private.season_for('Lahore', now()), 'Lahore', 40, 'first_visit', 'a7400000-0000-4000-8000-000000000081',
   pg_temp.cafe(3), 'a7400000-0000-4000-8000-000000000081', greatest(pg_temp.month_start(), now() - interval '1 hour'));
insert into public.season_totals (user_id, season_id, xp, reached_at) values
  (pg_temp.uid(8), private.season_for('Lahore', now()), 70, greatest(pg_temp.month_start(), now() - interval '1 hour'));

-- =============================================================================
-- Grants
-- =============================================================================
select ok(has_function_privilege('anon', 'public.staff_redeem_reward(text, text, uuid)', 'execute'),
  'anon can call staff_redeem_reward (authorised by the shift token)');
select ok(has_function_privilege('anon', 'public.staff_undo_visit(text, uuid)', 'execute'),
  'anon can call staff_undo_visit (authorised by the shift token)');

-- =============================================================================
-- Redeem
-- =============================================================================
-- Customer 1 fills a card at café 1, then redeems at café 2 (same brand, D48).
select pg_temp.keep('r1', pg_temp.rec('tok-a1', 1, 6, -1));
select pg_temp.put('reward1', pg_temp.j('r1') -> 'rewards_created' -> 0 ->> 'id');
select pg_temp.put('total1', pg_temp.total(1));
select pg_temp.put('counts_before_redeem', pg_temp.counts_core());

select pg_temp.keep('x1', pg_temp.redeem('tok-a2', 1, pg_temp.got('reward1')::uuid));
select is(pg_temp.j('x1') ->> 'status', 'redeemed', 'redeem: at another café of the same brand (D48)');
select is(pg_temp.j('x1') -> 'reward',
  jsonb_build_object('id', pg_temp.got('reward1')::uuid, 'reward_text', '6 punches = 1 free drink', 'redeemed_at', now()),
  'redeem: returns the reward redeemed');
select ok(exists (select 1 from public.rewards r
                   where r.id = pg_temp.got('reward1')::uuid and r.redeemed_at = now()
                     and r.redeemed_cafe_id = pg_temp.cafe(2) and r.redeemed_staff_id = pg_temp.staff(5)),
  'redeem: records when, at which café and by which staff member');
select ok((pg_temp.j('x1') -> 'card' ->> 'rewards_ready')::int = 0 and (pg_temp.j('x1') -> 'card' ->> 'punches')::int = 0
      and pg_temp.j('x1') -> 'customer' ->> 'display_name' = 'Sara Khan',
  'redeem: returns the customer and the card after');
select is(pg_temp.counts_core(), pg_temp.got('counts_before_redeem'),
  'redeem: no punch, XP, visit, card or other reward row changes');
select is(pg_temp.total(1), pg_temp.got('total1'), 'redeem: the free drink adds no XP');

select pg_temp.keep('x1r', pg_temp.rec('tok-a2', 1, 2));
select ok(pg_temp.j('x1r') ->> 'status' = 'recorded' and (pg_temp.j('x1r') -> 'card' ->> 'punches')::int = 2,
  'redeem: the code is not used up, so the same scan records the drinks on the new card');

select pg_temp.put('counts_before_repeat', pg_temp.counts());
select is(pg_temp.redeem('tok-a1', 1, pg_temp.got('reward1')::uuid, 1),
  jsonb_build_object('status', 'already_redeemed', 'redeemed_at', now(), 'cafe_id', pg_temp.cafe(2),
                     'cafe_name', 'Chain DHA'),
  'redeem: a second time says when and where it was redeemed');
select ok(pg_temp.counts() = pg_temp.got('counts_before_repeat')
      and exists (select 1 from public.rewards where id = pg_temp.got('reward1')::uuid
                                                 and redeemed_cafe_id = pg_temp.cafe(2) and redeemed_staff_id = pg_temp.staff(5)),
  'redeem: a repeat writes nothing');

-- Customer 3's reward, tried with the wrong customer, brand, code and shift.
select pg_temp.keep('r3', pg_temp.rec('tok-a1', 3, 6, -1));
select pg_temp.put('reward3', pg_temp.j('r3') -> 'rewards_created' -> 0 ->> 'id');
select pg_temp.put('counts_before_refusals', pg_temp.counts());
select is(pg_temp.redeem('tok-a1', 2, pg_temp.got('reward3')::uuid), '{"status": "not_this_customer"}'::jsonb,
  'redeem: another customer''s pass is refused');
select is(pg_temp.redeem('tok-b1', 3, pg_temp.got('reward3')::uuid), '{"status": "other_brand"}'::jsonb,
  'redeem: a café of another brand is refused');
select is(pg_temp.redeem('tok-a1', 3, pg_temp.got('reward3')::uuid, -2),
  '{"status": "invalid_pass", "reason": "code"}'::jsonb, 'redeem: an old code is refused');
select is(public.staff_redeem_reward('tok-a1', 'hello', pg_temp.got('reward3')::uuid),
  '{"status": "invalid_pass", "reason": "format"}'::jsonb, 'redeem: text that is not a pass is refused');
select is(pg_temp.redeem('tok-a1', 3, gen_random_uuid()), '{"status": "not_found"}'::jsonb,
  'redeem: an unknown reward is not found');
select throws_ok(format($$ select pg_temp.redeem('tok-expired', 3, %L) $$, pg_temp.got('reward3')),
  'CF003', null, 'redeem: an expired shift is refused');
select is(pg_temp.redeem('tok-a1', 4, 'a7400000-0000-4000-8000-000000000041'),
  jsonb_build_object('status', 'expired', 'expires_at', now() - interval '1 day'), 'redeem: an expired reward is refused');
select is(pg_temp.redeem('tok-a1', 4, 'a7400000-0000-4000-8000-000000000042') ->> 'status', 'expired',
  'redeem: a reward expires at its expiry time');
select is(pg_temp.counts(), pg_temp.got('counts_before_refusals'), 'redeem: refusals write nothing');

select pg_temp.put('p3', pg_temp.pass(3));
select pg_temp.login_anon();
select is(public.staff_redeem_reward('tok-a1', pg_temp.got('p3'), pg_temp.got('reward3')::uuid) ->> 'status', 'redeemed',
  'anon: redeems with a live shift token');
select pg_temp.as_postgres();

-- =============================================================================
-- Undo a plain visit: everything back, code window still used
-- =============================================================================
select pg_temp.keep('v6', pg_temp.rec('tok-a1', 6, 2));
select pg_temp.keep('u6', pg_temp.undo('tok-a1', pg_temp.vid('v6')));

select is(pg_temp.j('u6') ->> 'status', 'undone', 'undo: undone');
select is(pg_temp.j('u6') - 'card' - 'customer',
  jsonb_build_object('status', 'undone', 'visit_id', pg_temp.vid('v6'), 'punches_removed', 2,
                     'rewards_voided', '[]'::jsonb, 'xp_removed', 60),
  'undo: returns what was taken back');
select is((pg_temp.j('u6') -> 'card' ->> 'punches')::int, 0, 'undo: returns the card after');
select ok(exists (select 1 from public.visits where id = pg_temp.vid('v6')
                                              and undone_at = now() and undone_staff_id = pg_temp.staff(1)),
  'undo: the visit is marked undone, with when and by whom');
select results_eq(
  format('select delta, reason, reverses is not null from public.punch_ledger where user_id = %L order by id', pg_temp.uid(6)),
  $$ values (2, 'visit'::text, false), (-2, 'undo', true) $$,
  'undo: a new ledger row reverses the punches');
select ok((select punches from public.cards where user_id = pg_temp.uid(6)) = 0
      and (select sum(delta) from public.punch_ledger where user_id = pg_temp.uid(6)) = 0,
  'undo: the card is back to 0, the ledger''s sum');
select results_eq(
  format('select source, delta from public.xp_ledger where user_id = %L order by id', pg_temp.uid(6)),
  $$ values ('visit'::text, 20), ('first_visit', 40), ('undo', -20), ('undo', -40) $$,
  'undo: new XP rows reverse the drinks and the first-visit bonus');
select is(pg_temp.total(6), 'none', 'undo: a season total back at 0 goes, as if never reached');

select is(pg_temp.scan('tok-a1', 6), '{"status": "undone"}'::jsonb,
  'undo: scanning the same code says it was undone, so the barista asks for the next code');
select is(pg_temp.rec('tok-a1', 6, 2), '{"status": "undone"}'::jsonb,
  'undo: recording the same code again is refused as undone');
select is(pg_temp.rec('tok-b1', 6, 2), '{"status": "code_used"}'::jsonb,
  'undo: the same code at another café is still used');

select pg_temp.put('counts_before_again', pg_temp.counts());
select is(pg_temp.undo('tok-a1', pg_temp.vid('v6')),
  jsonb_build_object('status', 'already_undone', 'undone_at', now()), 'undo: a second time says it is already undone');
select is(pg_temp.counts(), pg_temp.got('counts_before_again'), 'undo: a repeat writes nothing');

select pg_temp.keep('v6b', pg_temp.rec('tok-a1', 6, 3, 1));
select is(pg_temp.j('v6b') -> 'xp', '{"drinks": 30, "first_visit": 40}'::jsonb,
  'after undo: the next visit earns the full 3 drinks and the first-visit bonus again');
select is((select sum(x.delta)::int from public.xp_ledger x
            where x.user_id = pg_temp.uid(6) and x.source = 'first_visit')
         + (select sum(u.delta)::int from public.xp_ledger u
              join public.xp_ledger f on f.id::text = u.source_id
             where u.user_id = pg_temp.uid(6) and u.source = 'undo' and f.source = 'first_visit'),
  40, 'after undo: the first-visit bonus stands once, net');
select is(pg_temp.total(6), '70@' || now(), 'after undo: the season total is as if only the new visit happened');

-- Two check-ins, the second undone: a third still earns.
select pg_temp.keep('v7a', pg_temp.rec('tok-a1', 7, 1, -1));
select pg_temp.keep('v7b', pg_temp.rec('tok-a1', 7, 1));
select pg_temp.keep('u7', pg_temp.undo('tok-a1', pg_temp.vid('v7b')));
select is(pg_temp.rec('tok-a1', 7, 1, 1) -> 'xp', '{"drinks": 10, "first_visit": 0}'::jsonb,
  'after undo: an undone check-in does not count toward the 2 a day');

-- =============================================================================
-- Undo a card overflow of several rewards
-- =============================================================================
select pg_temp.keep('v9a', pg_temp.rec('tok-a1', 9, 4, -1));
select pg_temp.keep('card9', pg_temp.card(9));
select pg_temp.put('total9', pg_temp.total(9));
select pg_temp.keep('v9b', pg_temp.rec('tok-a1', 9, 15));
select is(jsonb_array_length(pg_temp.j('v9b') -> 'rewards_created'), 3, 'overflow: 4 then 15 drinks make 3 rewards');

select pg_temp.keep('u9', pg_temp.undo('tok-a1', pg_temp.vid('v9b')));
select is(pg_temp.j('u9') ->> 'status', 'undone', 'overflow undo: undone');
select is((select jsonb_agg(x order by x) from jsonb_array_elements_text(pg_temp.j('u9') -> 'rewards_voided') x),
          (select jsonb_agg(r ->> 'id' order by r ->> 'id') from jsonb_array_elements(pg_temp.j('v9b') -> 'rewards_created') r),
  'overflow undo: all 3 rewards it created are voided');
select is(pg_temp.card(9), pg_temp.j('card9'), 'overflow undo: the card is exactly as before, 4 punches and no rewards');
select is(pg_temp.j('u9') -> 'card', pg_temp.j('card9'), 'overflow undo: and returns that card');
select is((select count(*) from public.rewards where visit_id = pg_temp.vid('v9b') and voided_at = now()), 3::bigint,
  'overflow undo: each reward records when it was voided');
select results_eq(
  format($$ select delta, reason from public.punch_ledger where user_id = %L and reason = 'undo' order by id $$, pg_temp.uid(9)),
  $$ values (-15, 'undo'::text), (6, 'undo'), (6, 'undo'), (6, 'undo') $$,
  'overflow undo: new rows reverse the 15 punches and the 3 full cards');
select ok((select punches from public.cards where user_id = pg_temp.uid(9))
          = (select sum(delta) from public.punch_ledger where user_id = pg_temp.uid(9)),
  'overflow undo: the card''s punches equal the ledger''s sum');
select is(pg_temp.total(9), pg_temp.got('total9'), 'overflow undo: the season total is as before');
select ok(exists (select 1 from public.flags where visit_id = pg_temp.vid('v9b') and status = 'open'
                                             and detail = '{"drinks": 15}'::jsonb),
  'overflow undo: the large-order flag stays');
select is(pg_temp.redeem('tok-a1', 9, (pg_temp.j('v9b') -> 'rewards_created' -> 0 ->> 'id')::uuid, 1),
  '{"status": "not_found"}'::jsonb, 'overflow undo: a voided reward cannot be redeemed');

-- Customer 8: an undo puts reached_at back to the last XP that stands.
select pg_temp.put('total8', pg_temp.total(8));
select pg_temp.keep('v8', pg_temp.rec('tok-a1', 8, 2));
select isnt(pg_temp.total(8), pg_temp.got('total8'), 'season total: a visit adds XP and moves reached_at');
select pg_temp.keep('u8', pg_temp.undo('tok-a1', pg_temp.vid('v8')));
select is(pg_temp.total(8), pg_temp.got('total8'), 'season total: undo puts back the XP and when it was reached');

-- =============================================================================
-- Undo refusals
-- =============================================================================
select pg_temp.keep('v10', pg_temp.rec('tok-a1', 10, 1));
update public.visits set created_at = now() - interval '10 minutes 1 second' where id = pg_temp.vid('v10');
select pg_temp.put('counts_before_late', pg_temp.counts());
select is(pg_temp.undo('tok-a1', pg_temp.vid('v10')), '{"status": "too_late"}'::jsonb,
  'undo: more than 10 minutes after the visit is too late');
select is(pg_temp.counts(), pg_temp.got('counts_before_late'), 'undo: too late writes nothing');

select pg_temp.keep('v11', pg_temp.rec('tok-a1', 11, 1));
update public.visits set created_at = now() - interval '10 minutes' where id = pg_temp.vid('v11');
select is(pg_temp.undo('tok-a1', pg_temp.vid('v11')) ->> 'status', 'undone', 'undo: exactly 10 minutes after is allowed');

select pg_temp.keep('v12', pg_temp.rec('tok-a1', 12, 1));
select is(pg_temp.undo('tok-a2', pg_temp.vid('v12')), '{"status": "other_cafe"}'::jsonb,
  'undo: another café of the same brand cannot undo it');
select is(pg_temp.undo('tok-b1', pg_temp.vid('v12')), '{"status": "other_cafe"}'::jsonb,
  'undo: another brand''s café cannot undo it');

select pg_temp.keep('v13a', pg_temp.rec('tok-a1', 13, 2, -1));
select pg_temp.keep('v13b', pg_temp.rec('tok-a2', 13, 2));
select is(pg_temp.undo('tok-a1', pg_temp.vid('v13a')), '{"status": "not_latest"}'::jsonb,
  'undo: not when the customer has a later visit at the brand');
select is(pg_temp.undo('tok-a2', pg_temp.vid('v13b')) ->> 'status', 'undone', 'undo: the later visit can be undone');
select is(pg_temp.undo('tok-a1', pg_temp.vid('v13a')) ->> 'status', 'undone',
  'undo: then the earlier one is the latest again');
select ok((select punches from public.cards where user_id = pg_temp.uid(13)) = 0
      and pg_temp.total(13) = 'none',
  'undo: undoing both leaves nothing');

select pg_temp.keep('v14a', pg_temp.rec('tok-a1', 14, 2, -1));
select pg_temp.keep('v14b', pg_temp.rec('tok-b1', 14, 2));
select is(pg_temp.undo('tok-a1', pg_temp.vid('v14a')) ->> 'status', 'undone',
  'undo: a later visit at another brand does not block it');
select is(pg_temp.total(14), '60@' || now(), 'undo: the other brand''s visit keeps its XP');

select pg_temp.keep('v15', pg_temp.rec('tok-a1', 15, 6, -1));
select pg_temp.keep('x15', pg_temp.redeem('tok-a1', 15, (pg_temp.j('v15') -> 'rewards_created' -> 0 ->> 'id')::uuid));
select pg_temp.put('counts_before_used', pg_temp.counts());
select is(pg_temp.undo('tok-a1', pg_temp.vid('v15')), '{"status": "reward_used"}'::jsonb,
  'undo: not when a reward it created has been redeemed');
select is(pg_temp.counts(), pg_temp.got('counts_before_used'), 'undo: refused, it writes nothing');

select is(pg_temp.undo('tok-a1', gen_random_uuid()), '{"status": "not_found"}'::jsonb, 'undo: an unknown visit is not found');
select throws_ok(format($$ select pg_temp.undo('tok-expired', %L) $$, pg_temp.vid('v12')),
  'CF003', null, 'undo: an expired shift is refused');

select pg_temp.keep('v16', pg_temp.rec('tok-a1', 16, 1));
select pg_temp.login_anon();
select is(public.staff_undo_visit('tok-a1', pg_temp.vid('v16')) ->> 'status', 'undone',
  'anon: undoes with a live shift token');
select pg_temp.as_postgres();

-- =============================================================================
-- The ledgers stay append-only: each row is reversed once, by a new row
-- =============================================================================
select throws_ok(
  format($$ insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reverses)
            select user_id, brand_id, cafe_id, -delta, 'undo', visit_id, id from public.punch_ledger
             where user_id = %L and reason = 'visit' and visit_id = %L $$, pg_temp.uid(6), pg_temp.vid('v6')),
  '23505', null, 'ledger: a punch row cannot be reversed twice');
select throws_ok(
  format($$ insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
            select user_id, season_id, city, -delta, 'undo', id::text from public.xp_ledger
             where user_id = %L and source = 'visit' and visit_id = %L $$, pg_temp.uid(6), pg_temp.vid('v6')),
  '23505', null, 'ledger: an XP row cannot be reversed twice');
select throws_ok(
  format($$ insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id)
            values (%L, %L, %L, 1, 'undo', %L) $$, pg_temp.uid(6), pg_temp.brand(1), pg_temp.cafe(1), pg_temp.vid('v6')),
  '23514', null, 'ledger: an undo row must name the row it reverses');

select * from finish();
rollback;
