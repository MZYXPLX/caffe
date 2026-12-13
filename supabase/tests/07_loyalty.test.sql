-- M3 step 1: the check-in pass, staff_scan and staff_record_visit, and the loyalty tables.
-- TOTP against the RFC test vectors, drift windows, replay, card overflow across several
-- rewards, a chain's shared card, XP caps by Asia/Karachi day, the first-visit bonus once only,
-- staff refusals, the drinks limit, the large-order flag, shifts that are not valid, row-level
-- security and the append-only ledgers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(155);

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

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

-- Values carried between statements, for this transaction only.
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

-- Fixture ids by number: customer n, their phone's device n, and so on.
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('73000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d7300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c7300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b7300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f7300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- The pass device n shows `step` windows from now (0 is the current window). As postgres only.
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

-- Row counts of every loyalty table, to show that something wrote nothing.
create function pg_temp.counts() returns text language sql as $$
  select concat_ws(',',
    (select count(*) from public.visits), (select count(*) from private.visit_results),
    (select count(*) from public.cards), (select count(*) from public.punch_ledger),
    (select count(*) from public.rewards), (select count(*) from public.xp_ledger),
    (select count(*) from public.season_totals), (select count(*) from public.seasons),
    (select count(*) from public.flags))
$$;
-- Everything one customer has in the loyalty tables.
create function pg_temp.rows_for(n integer) returns bigint language sql as $$
  select (select count(*) from public.visits where user_id = pg_temp.uid(n))
       + (select count(*) from public.cards where user_id = pg_temp.uid(n))
       + (select count(*) from public.punch_ledger where user_id = pg_temp.uid(n))
       + (select count(*) from public.rewards where user_id = pg_temp.uid(n))
       + (select count(*) from public.xp_ledger where user_id = pg_temp.uid(n))
       + (select count(*) from public.season_totals where user_id = pg_temp.uid(n))
       + (select count(*) from public.flags where user_id = pg_temp.uid(n))
$$;
create function pg_temp.month_start() returns timestamptz language sql stable as $$
  select date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
create function pg_temp.day_start() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- Customers 1 to 20, each with one phone (device n). Ali Raza (1) has a name; 2 has none.
-- 4 is a barista at café 1, 5 at café 2 (same brand), 6 at café 3 (another brand), 7 was a
-- barista at café 1 and was removed, 8 owns café 1, 9 is on the Caffe team.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230073000' || lpad(n::text, 2, '0') from generate_series(1, 20) n;

update public.users set display_name = 'Ali Raza' where id = pg_temp.uid(1);
insert into public.admins (user_id) values (pg_temp.uid(9));

insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 20) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 20) n;
-- Device 3 is revoked (its secret kept here, to show revoked_at alone refuses it). Device 23
-- belongs to customer 3 and has no secret, as after revoke_device.
update public.devices set revoked_at = now() where id = pg_temp.dev(3);
insert into public.devices (id, user_id, platform) values (pg_temp.dev(23), pg_temp.uid(3), 'ios');

-- Brand 1 is a chain (cafés 1 and 2, 6 slots, up to 20 drinks). Brand 2 has café 3 (8 slots,
-- up to 5 drinks). Brand 3 has café 4, in Islamabad.
insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  (pg_temp.brand(1), 'Chain Brand', 6, '6 punches = 1 free drink', 20),
  (pg_temp.brand(2), 'Small Brand', 8, '8 punches = 1 free drink', 5),
  (pg_temp.brand(3), 'North Brand', 6, '6 punches = 1 free drink', 20);

insert into public.cafes (id, brand_id, name, location, area, city, status) values
  (pg_temp.cafe(1), pg_temp.brand(1), 'Chain Gulberg',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live'),
  (pg_temp.cafe(2), pg_temp.brand(1), 'Chain DHA',
   extensions.st_point(74.40, 31.46, 4326)::extensions.geography, 'DHA Phase 5', 'Lahore', 'live'),
  (pg_temp.cafe(3), pg_temp.brand(2), 'Small Café',
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live'),
  (pg_temp.cafe(4), pg_temp.brand(3), 'North Café',
   extensions.st_point(73.05, 33.72, 4326)::extensions.geography, 'F-7', 'Islamabad', 'live');

insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, removed_at) values
  (pg_temp.staff(1), pg_temp.cafe(1), null, 'Bilal', 'barista', null),
  (pg_temp.staff(2), pg_temp.cafe(1), pg_temp.uid(4), 'Ayesha', 'barista', null),
  (pg_temp.staff(3), pg_temp.cafe(1), pg_temp.uid(7), 'Omar', 'barista', now()),
  (pg_temp.staff(4), pg_temp.cafe(1), pg_temp.uid(8), 'Hina', 'owner', null),
  (pg_temp.staff(5), pg_temp.cafe(2), null, 'Kamran', 'barista', null),
  (pg_temp.staff(6), pg_temp.cafe(2), pg_temp.uid(5), 'Nida', 'barista', null),
  (pg_temp.staff(7), pg_temp.cafe(3), null, 'Zoya', 'barista', null),
  (pg_temp.staff(8), pg_temp.cafe(3), pg_temp.uid(6), 'Danish', 'barista', null),
  (pg_temp.staff(9), pg_temp.cafe(4), null, 'Imran', 'barista', null),
  (pg_temp.staff(10), pg_temp.cafe(1), null, 'Faisal', 'barista', now());

insert into public.counter_devices (id, cafe_id) values
  ('e7300000-0000-4000-8000-000000000001', pg_temp.cafe(1)),
  ('e7300000-0000-4000-8000-000000000002', pg_temp.cafe(2)),
  ('e7300000-0000-4000-8000-000000000003', pg_temp.cafe(3)),
  ('e7300000-0000-4000-8000-000000000004', pg_temp.cafe(4));

-- Shift tokens. tok-removed belongs to Faisal, who has since been removed.
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at, ended_at) values
  (private.secret_digest('tok-a1'), 'e7300000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now(), now() + interval '12 hours', null),
  (private.secret_digest('tok-a2'), 'e7300000-0000-4000-8000-000000000002', pg_temp.cafe(2), pg_temp.staff(5), now(), now() + interval '12 hours', null),
  (private.secret_digest('tok-b1'), 'e7300000-0000-4000-8000-000000000003', pg_temp.cafe(3), pg_temp.staff(7), now(), now() + interval '12 hours', null),
  (private.secret_digest('tok-c1'), 'e7300000-0000-4000-8000-000000000004', pg_temp.cafe(4), pg_temp.staff(9), now(), now() + interval '12 hours', null),
  (private.secret_digest('tok-expired'), 'e7300000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now() - interval '13 hours', now() - interval '1 hour', null),
  (private.secret_digest('tok-ended'), 'e7300000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now() - interval '1 hour', now() + interval '11 hours', now()),
  (private.secret_digest('tok-removed'), 'e7300000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(10), now(), now() + interval '12 hours', null);

-- Customer 2's rewards from earlier: one ready (issued at café 2), one expired, one redeemed,
-- and one at another brand.
insert into public.rewards (id, user_id, brand_id, cafe_id, reward_text, created_at, expires_at,
                            redeemed_at, redeemed_cafe_id, redeemed_staff_id) values
  ('a7300000-0000-4000-8000-000000000101', pg_temp.uid(2), pg_temp.brand(1), pg_temp.cafe(2), 'Old reward text',
   now() - interval '1 day', now() + interval '89 days', null, null, null),
  ('a7300000-0000-4000-8000-000000000102', pg_temp.uid(2), pg_temp.brand(1), pg_temp.cafe(1), 'Expired',
   now() - interval '100 days', now() - interval '10 days', null, null, null),
  ('a7300000-0000-4000-8000-000000000103', pg_temp.uid(2), pg_temp.brand(1), pg_temp.cafe(1), 'Redeemed',
   now() - interval '5 days', now() + interval '85 days', now() - interval '1 day', pg_temp.cafe(1), pg_temp.staff(1)),
  ('a7300000-0000-4000-8000-000000000104', pg_temp.uid(2), pg_temp.brand(2), pg_temp.cafe(3), 'Other brand',
   now() - interval '1 day', now() + interval '89 days', null, null, null);

-- Customer 13: two check-ins at café 1 one second before midnight in Asia/Karachi (yesterday
-- there), 3 drinks of XP. Customer 14: two check-ins at café 1 at midnight today, Karachi time.
insert into public.visits (id, user_id, cafe_id, staff_id, device_id, drinks, code_window, created_at) values
  ('a7300000-0000-4000-8000-000000000001', pg_temp.uid(13), pg_temp.cafe(1), pg_temp.staff(1), pg_temp.dev(13), 2, 1001, pg_temp.day_start() - interval '1 second'),
  ('a7300000-0000-4000-8000-000000000002', pg_temp.uid(13), pg_temp.cafe(1), pg_temp.staff(1), pg_temp.dev(13), 1, 1002, pg_temp.day_start() - interval '1 second'),
  ('a7300000-0000-4000-8000-000000000003', pg_temp.uid(14), pg_temp.cafe(1), pg_temp.staff(1), pg_temp.dev(14), 1, 1003, pg_temp.day_start()),
  ('a7300000-0000-4000-8000-000000000004', pg_temp.uid(14), pg_temp.cafe(1), pg_temp.staff(1), pg_temp.dev(14), 1, 1004, pg_temp.day_start());

insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
select v.user_id, private.season_for('Lahore', v.created_at), 'Lahore', 10 * v.drinks, 'visit', v.id::text, v.cafe_id, v.id
  from public.visits v;
insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id) values
  (pg_temp.uid(13), private.season_for('Lahore', pg_temp.day_start() - interval '1 second'), 'Lahore', 40, 'first_visit',
   pg_temp.uid(13)::text || ':' || pg_temp.cafe(1)::text, pg_temp.cafe(1), 'a7300000-0000-4000-8000-000000000001'),
  (pg_temp.uid(14), private.season_for('Lahore', pg_temp.day_start()), 'Lahore', 40, 'first_visit',
   pg_temp.uid(14)::text || ':' || pg_temp.cafe(1)::text, pg_temp.cafe(1), 'a7300000-0000-4000-8000-000000000003');

-- =============================================================================
-- Grants and structure
-- =============================================================================
select ok(has_function_privilege('anon', 'public.staff_scan(text, text)', 'execute'),
  'anon can call staff_scan (authorised by the shift token)');
select ok(has_function_privilege('anon', 'public.staff_record_visit(text, text, integer)', 'execute'),
  'anon can call staff_record_visit (authorised by the shift token)');
select ok(not exists (
    select 1
      from unnest(array['public.seasons', 'public.visits', 'public.rewards', 'public.punch_ledger',
                        'public.cards', 'public.xp_ledger', 'public.season_totals', 'public.flags']) t,
           unnest(array['anon', 'authenticated']) r,
           unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     where has_table_privilege(r, t, p)),
  'no client role can write any loyalty table');
select ok(not exists (
    select 1
      from unnest(array['public.visits', 'public.rewards', 'public.punch_ledger', 'public.cards',
                        'public.xp_ledger', 'public.season_totals', 'public.flags']) t
     where has_table_privilege('anon', t, 'SELECT')),
  'anon can read none of the loyalty tables but seasons');
select ok(not exists (
    select 1
      from unnest(array['private.totp_code(bytea, bigint, integer)', 'private.verify_pass(text)',
                        'private.season_for(text, timestamptz)', 'private.card_state(uuid, uuid)']) f,
           unnest(array['anon', 'authenticated']) r
     where has_function_privilege(r, f, 'execute')),
  'clients cannot call the pass and ledger helpers');
select ok((select bool_and(c.relrowsecurity) from pg_class c
            where c.oid in ('public.seasons'::regclass, 'public.visits'::regclass, 'public.rewards'::regclass,
                            'public.punch_ledger'::regclass, 'public.cards'::regclass, 'public.xp_ledger'::regclass,
                            'public.season_totals'::regclass, 'public.flags'::regclass,
                            'private.visit_results'::regclass)),
  'RLS is on for every loyalty table, and private.visit_results');

-- =============================================================================
-- TOTP: RFC 6238 appendix B (SHA-1, 8 digits) and RFC 4226 appendix D (6 digits),
-- secret "12345678901234567890"
-- =============================================================================
select pg_temp.put('rfc', encode(convert_to('12345678901234567890', 'UTF8'), 'hex'));

select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(59)), 8),
  '94287082', 'RFC 6238 at 59 s');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(1111111109)), 8),
  '07081804', 'RFC 6238 at 1111111109 s');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(1111111111)), 8),
  '14050471', 'RFC 6238 at 1111111111 s');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(1234567890)), 8),
  '89005924', 'RFC 6238 at 1234567890 s');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(2000000000)), 8),
  '69279037', 'RFC 6238 at 2000000000 s');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(20000000000)), 8),
  '65353130', 'RFC 6238 at 20000000000 s');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), 0), '755224', 'RFC 4226, counter 0, 6 digits');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), 9), '520489', 'RFC 4226, counter 9, 6 digits');
select is(private.totp_code(decode(pg_temp.got('rfc'), 'hex'), private.code_window(to_timestamp(59))), '287082',
  'the pass uses 6 digits, with leading zeros kept');
select is(private.code_window(to_timestamp(60)), 2::bigint, 'the code changes every 30 seconds');
select is(private.base32_encode(decode(pg_temp.got('rfc'), 'hex')), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
  'the base32 secret register_device gives the app is the same key');

-- =============================================================================
-- The pass: drift windows, wrong codes, bad payloads and revoked devices
-- =============================================================================
select pg_temp.put('counts_before_scans', pg_temp.counts());

select is(pg_temp.scan('tok-a1', 1) ->> 'status', 'ok', 'pass: the current code is accepted');
select is(pg_temp.scan('tok-a1', 1, -1) ->> 'status', 'ok', 'pass: the previous code is accepted (clock drift)');
select is(pg_temp.scan('tok-a1', 1, 1) ->> 'status', 'ok', 'pass: the next code is accepted (clock drift)');
select is(pg_temp.scan('tok-a1', 1, -2), '{"status": "invalid_pass", "reason": "code"}'::jsonb,
  'pass: a code two windows old is refused');
select is(pg_temp.scan('tok-a1', 1, 2), '{"status": "invalid_pass", "reason": "code"}'::jsonb,
  'pass: a code two windows ahead is refused');
select is(public.staff_scan('tok-a1',
    'caffe1:' || pg_temp.dev(1) || ':' || lpad(((split_part(pg_temp.pass(1), ':', 3)::int + 1) % 1000000)::text, 6, '0')),
  '{"status": "invalid_pass", "reason": "code"}'::jsonb, 'pass: a wrong code is refused');
select is(public.staff_scan('tok-a1', 'hello'), '{"status": "invalid_pass", "reason": "format"}'::jsonb,
  'pass: text that is not a pass is refused');
select is(public.staff_scan('tok-a1', replace(pg_temp.pass(1), 'caffe1:', 'caffe2:')),
  '{"status": "invalid_pass", "reason": "format"}'::jsonb, 'pass: another payload version is refused');
select is(public.staff_scan('tok-a1', null), '{"status": "invalid_pass", "reason": "format"}'::jsonb,
  'pass: an empty payload is refused');
select is(public.staff_scan('tok-a1', 'caffe1:' || gen_random_uuid() || ':123456'),
  '{"status": "invalid_pass", "reason": "device"}'::jsonb, 'pass: an unknown device is refused');
select is(pg_temp.scan('tok-a1', 3), '{"status": "invalid_pass", "reason": "device"}'::jsonb,
  'pass: a revoked device is refused');
select is(public.staff_scan('tok-a1', 'caffe1:' || pg_temp.dev(23) || ':123456'),
  '{"status": "invalid_pass", "reason": "device"}'::jsonb, 'pass: a device whose secret was deleted is refused');
select is(public.staff_scan('tok-a1', upper(pg_temp.pass(1))) ->> 'status', 'invalid_pass',
  'pass: the prefix is lower case');
select is(public.staff_scan('tok-a1', 'caffe1:' || upper(pg_temp.dev(1)::text) || ':' || split_part(pg_temp.pass(1), ':', 3)) ->> 'status',
  'ok', 'pass: the device id is read in either case');

-- =============================================================================
-- staff_scan: what the counter sees
-- =============================================================================
select is(pg_temp.scan('tok-a1', 1) -> 'customer' ->> 'display_name', 'Ali Raza', 'scan: the customer''s name');
select is(pg_temp.scan('tok-a1', 2) -> 'customer' ->> 'display_name', 'Caffe member',
  'scan: "Caffe member" for a customer with no name');
select is(pg_temp.scan('tok-a1', 1) -> 'card',
  jsonb_build_object('brand_id', pg_temp.brand(1), 'brand_name', 'Chain Brand', 'slots', 6,
                     'reward_text', '6 punches = 1 free drink', 'punches', 0, 'rewards_ready', 0,
                     'rewards', '[]'::jsonb),
  'scan: a customer with no card yet sees an empty card for this café''s brand');
select ok((pg_temp.scan('tok-a1', 2) -> 'card' ->> 'rewards_ready')::int = 1
      and pg_temp.scan('tok-a1', 2) -> 'card' -> 'rewards' -> 0 ->> 'id' = 'a7300000-0000-4000-8000-000000000101'
      and pg_temp.scan('tok-a1', 2) -> 'card' -> 'rewards' -> 0 ->> 'reward_text' = 'Old reward text',
  'scan: ready rewards of the brand from any of its cafés (D48), not expired, redeemed or other brands''');
select is(pg_temp.scan('tok-a1', 1) ->> 'is_staff_here', 'false', 'scan: a customer is not staff here');
select is(pg_temp.scan('tok-a1', 4) ->> 'is_staff_here', 'true', 'scan: a barista with an account is staff here');
select is(pg_temp.scan('tok-a1', 8) ->> 'is_staff_here', 'true', 'scan: the owner is staff here');
select is(pg_temp.scan('tok-a1', 5) ->> 'is_staff_here', 'true',
  'scan: staff at another café of the same brand count as staff here (shared card)');
select is(pg_temp.scan('tok-a1', 6) ->> 'is_staff_here', 'false', 'scan: staff of another brand are not staff here');
select is(pg_temp.scan('tok-a1', 7) ->> 'is_staff_here', 'false', 'scan: removed staff are not staff here');
select is(pg_temp.scan('tok-a1', 1) ->> 'max_drinks', '20', 'scan: the brand''s drinks limit');
select is(pg_temp.scan('tok-b1', 1) ->> 'max_drinks', '5', 'scan: another brand''s drinks limit');
select is(pg_temp.scan('tok-a1', 1) ->> 'already_recorded', 'false', 'scan: a fresh code is not recorded yet');
select throws_ok($$ select pg_temp.scan('tok-expired', 1) $$, 'CF003', null, 'scan: an expired shift is refused');
select throws_ok($$ select pg_temp.scan('tok-ended', 1) $$, 'CF003', null, 'scan: an ended shift is refused');
select throws_ok($$ select pg_temp.scan('tok-removed', 1) $$, 'CF003', null,
  'scan: a shift whose staff member was removed is refused');
select throws_ok($$ select pg_temp.scan('not-a-token', 1) $$, 'CF003', null, 'scan: an unknown shift token is refused');
select is(pg_temp.counts(), pg_temp.got('counts_before_scans'), 'scan writes nothing');

select pg_temp.put('p20', pg_temp.pass(20));
select pg_temp.login_anon();
select is(public.staff_scan('tok-a1', pg_temp.got('p20')) ->> 'status', 'ok', 'anon: scans with a live shift token');
select pg_temp.as_postgres();

-- =============================================================================
-- staff_record_visit: one visit, its punches, XP and season
-- =============================================================================
select pg_temp.keep('r1', pg_temp.rec('tok-a1', 1, 2));

select is(pg_temp.j('r1') ->> 'status', 'recorded', 'record: recorded');
select is(pg_temp.j('r1') ->> 'repeat', 'false', 'record: not a repeat');
select is(pg_temp.j('r1') ->> 'punches_added', '2', 'record: one punch per drink');
select is(pg_temp.j('r1') -> 'rewards_created', '[]'::jsonb, 'record: no reward before the card is full');
select is(pg_temp.j('r1') -> 'card' ->> 'punches', '2', 'record: the new card state');
select is(pg_temp.j('r1') ->> 'xp_added', '60', 'record: 10 XP per drink plus 40 for a first visit');
select is(pg_temp.j('r1') -> 'xp', '{"drinks": 20, "first_visit": 40}'::jsonb, 'record: the XP, by kind');
select is(pg_temp.j('r1') -> 'customer' ->> 'display_name', 'Ali Raza', 'record: the customer''s name');
select ok(exists (
    select 1 from public.visits v
     where v.id = (pg_temp.j('r1') ->> 'visit_id')::uuid
       and v.user_id = pg_temp.uid(1) and v.cafe_id = pg_temp.cafe(1) and v.staff_id = pg_temp.staff(1)
       and v.device_id = pg_temp.dev(1) and v.drinks = 2 and v.event_id is null
       and v.code_window = private.code_window(now())),
  'record: the visit has the customer, café, the shift''s staff member, device, drinks and code window');
select results_eq(
  format('select delta, reason, cafe_id, staff_id, visit_id from public.punch_ledger where user_id = %L', pg_temp.uid(1)),
  format('values (2, %L::text, %L::uuid, %L::uuid, %L::uuid)', 'visit', pg_temp.cafe(1), pg_temp.staff(1),
         pg_temp.j('r1') ->> 'visit_id'),
  'record: one punch ledger row with the drinks, café, staff member and visit');
select ok((select c.punches from public.cards c where c.user_id = pg_temp.uid(1) and c.brand_id = pg_temp.brand(1)) = 2
      and (select sum(delta) from public.punch_ledger where user_id = pg_temp.uid(1) and brand_id = pg_temp.brand(1)) = 2,
  'record: the card''s punches equal the ledger''s sum');
select results_eq(
  format('select source, source_id, delta from public.xp_ledger where user_id = %L order by id', pg_temp.uid(1)),
  format('values (%L::text, %L::text, 20), (%L, %L, 40)', 'visit', pg_temp.j('r1') ->> 'visit_id',
         'first_visit', pg_temp.uid(1)::text || ':' || pg_temp.cafe(1)::text),
  'record: XP ledger rows keyed by the visit, and by customer and café for the first visit');
select ok(exists (
    select 1 from public.seasons s
     where s.city = 'Lahore' and s.starts_at = pg_temp.month_start()
       and s.ends_at = (date_trunc('month', now() at time zone 'Asia/Karachi') + interval '1 month') at time zone 'Asia/Karachi'),
  'record: XP creates the current Lahore season, this calendar month in Asia/Karachi');
select ok((select bool_and(s.city = 'Lahore' and s.starts_at = pg_temp.month_start() and x.city = 'Lahore')
             from public.xp_ledger x join public.seasons s on s.id = x.season_id
            where x.user_id = pg_temp.uid(1)),
  'record: the XP goes to that season');
select ok((select t.xp = 60 and t.reached_at = now() from public.season_totals t
            where t.user_id = pg_temp.uid(1) and t.season_id = (select id from public.seasons where city = 'Lahore' and starts_at = pg_temp.month_start())),
  'record: the season total is cached, with when it was reached');
select ok(not exists (select 1 from public.flags where user_id = pg_temp.uid(1)), 'record: 2 drinks are not flagged');

-- =============================================================================
-- Replay: the same code window returns the first result and writes nothing
-- =============================================================================
select pg_temp.put('counts_before_repeat', pg_temp.counts());
select pg_temp.keep('r1b', pg_temp.rec('tok-a1', 1, 2));
select pg_temp.keep('r1c', pg_temp.rec('tok-a1', 1, 7));

select is(pg_temp.j('r1b') - 'repeat', pg_temp.j('r1') - 'repeat', 'replay: returns the first result unchanged');
select is(pg_temp.j('r1b') ->> 'repeat', 'true', 'replay: marked as a repeat');
select is(pg_temp.j('r1c') - 'repeat', pg_temp.j('r1') - 'repeat',
  'replay: other drinks on the same code still return the first result');
select is(pg_temp.counts(), pg_temp.got('counts_before_repeat'), 'replay: writes nothing');
select ok((pg_temp.scan('tok-a1', 1) ->> 'already_recorded')::boolean
      and pg_temp.scan('tok-a1', 1) ->> 'status' = 'ok',
  'replay: a scan shows the code is already recorded here');
select is(pg_temp.rec('tok-b1', 1, 1), '{"status": "code_used"}'::jsonb,
  'replay: the same code at another café is refused');
select is(pg_temp.rec('tok-a2', 1, 1), '{"status": "code_used"}'::jsonb,
  'replay: the same code at another café of the same brand is refused');
select is(pg_temp.scan('tok-b1', 1), '{"status": "code_used"}'::jsonb,
  'replay: a scan at another café says the code is used');
select is(pg_temp.counts(), pg_temp.got('counts_before_repeat'), 'replay: refusals elsewhere write nothing');

-- The next windows are new visits.
select pg_temp.keep('r1m', pg_temp.rec('tok-a1', 1, 1, -1));
select pg_temp.keep('r1p', pg_temp.rec('tok-a1', 1, 1, 1));
select ok(exists (select 1 from public.visits
                   where id = (pg_temp.j('r1m') ->> 'visit_id')::uuid
                     and code_window = private.code_window(now()) - 1),
  'drift: the code window recorded is the one the code matched');
select is(pg_temp.j('r1m') -> 'xp', '{"drinks": 10, "first_visit": 0}'::jsonb,
  'XP: the second check-in counts only the third drink of the day, and no second first-visit bonus');
select ok((pg_temp.j('r1p') ->> 'xp_added')::int = 0 and (pg_temp.j('r1p') -> 'card' ->> 'punches')::int = 4,
  'XP: past the daily caps a visit earns no XP but still punches the card');
select is((select count(*) from public.xp_ledger where user_id = pg_temp.uid(1)), 3::bigint,
  'XP: no ledger row is written for 0 XP');
select is((select xp from public.season_totals where user_id = pg_temp.uid(1)), 70, 'XP: the season total adds up');

-- =============================================================================
-- XP caps per café per Asia/Karachi day
-- =============================================================================
select pg_temp.keep('c1', pg_temp.rec('tok-a1', 10, 1, -1));
select pg_temp.keep('c2', pg_temp.rec('tok-a1', 10, 1));
select pg_temp.keep('c3', pg_temp.rec('tok-a1', 10, 1, 1));
select is(array[(pg_temp.j('c1') ->> 'xp_added')::int, (pg_temp.j('c2') ->> 'xp_added')::int,
                (pg_temp.j('c3') ->> 'xp_added')::int],
  array[50, 10, 0], 'XP caps: only the first 2 check-ins at a café in a day earn, even under 3 drinks');

select pg_temp.keep('d1', pg_temp.rec('tok-a1', 11, 5));
select pg_temp.keep('d2', pg_temp.rec('tok-a1', 11, 2, -1));
select pg_temp.keep('d3', pg_temp.rec('tok-a2', 11, 4, 1));
select is(pg_temp.j('d1') -> 'xp', '{"drinks": 30, "first_visit": 40}'::jsonb,
  'XP caps: only 3 drinks count, even in one order');
select is(pg_temp.j('d2') ->> 'xp_added', '0', 'XP caps: more drinks at the same café that day earn nothing');
select is(pg_temp.j('d3') -> 'xp', '{"drinks": 30, "first_visit": 40}'::jsonb,
  'XP caps: they are per café, so another café of the same brand counts afresh, with its own first-visit bonus');
select ok((pg_temp.j('d3') -> 'card' ->> 'punches')::int = 5 and (pg_temp.j('d3') -> 'card' ->> 'rewards_ready')::int = 1,
  'card: a chain''s locations share one card (5 + 2 + 4 on 6 slots is one reward and 5 punches)');
select is((select xp from public.season_totals where user_id = pg_temp.uid(11)), 140, 'XP caps: season total 140');

select is(pg_temp.rec('tok-a1', 13, 3) -> 'xp', '{"drinks": 30, "first_visit": 0}'::jsonb,
  'XP caps: check-ins one second before midnight in Asia/Karachi are yesterday''s, and the first-visit bonus is not paid twice');
select is(pg_temp.rec('tok-a1', 14, 1) ->> 'xp_added', '0',
  'XP caps: two check-ins from midnight today in Asia/Karachi use up today''s');

-- The ledger keys make each award once only, whatever the code does.
select throws_ok(
  format($$ insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
            values (%L, (select id from public.seasons where city = 'Lahore' and starts_at = pg_temp.month_start()),
                    'Lahore', 40, 'first_visit', %L) $$,
         pg_temp.uid(1), pg_temp.uid(1)::text || ':' || pg_temp.cafe(1)::text),
  '23505', null, 'first-visit bonus: a second one for the same customer and café cannot be written');
select throws_ok(
  format($$ insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id)
            values (%L, (select id from public.seasons where city = 'Lahore' and starts_at = pg_temp.month_start()),
                    'Lahore', 10, 'visit', %L) $$,
         pg_temp.uid(1), pg_temp.j('r1') ->> 'visit_id'),
  '23505', null, 'XP: a second row for the same visit cannot be written');

-- =============================================================================
-- Cards: overflow across several rewards, exactly full, a chain's shared card
-- =============================================================================
select pg_temp.keep('o1', pg_temp.rec('tok-a1', 15, 4));
select pg_temp.keep('o2', pg_temp.rec('tok-a1', 15, 15, -1));

select is(jsonb_array_length(pg_temp.j('o2') -> 'rewards_created'), 3,
  'overflow: 4 then 15 drinks on a 6 slot card make 3 rewards');
select is(pg_temp.j('o2') -> 'card' ->> 'punches', '1', 'overflow: the leftover punch starts the next card');
select is(pg_temp.j('o2') -> 'card' ->> 'rewards_ready', '3', 'overflow: 3 rewards ready');
select results_eq(
  format('select delta, reason from public.punch_ledger where user_id = %L order by id', pg_temp.uid(15)),
  $$ values (4, 'visit'::text), (15, 'visit'), (-6, 'card_full'), (-6, 'card_full'), (-6, 'card_full') $$,
  'overflow: the ledger has the drinks, then one row of -6 per full card');
select ok((select punches from public.cards where user_id = pg_temp.uid(15) and brand_id = pg_temp.brand(1))
          = (select sum(delta) from public.punch_ledger where user_id = pg_temp.uid(15) and brand_id = pg_temp.brand(1)),
  'overflow: the card''s punches equal the ledger''s sum');
select is((select count(*) from public.rewards r
            where r.user_id = pg_temp.uid(15) and r.brand_id = pg_temp.brand(1) and r.cafe_id = pg_temp.cafe(1)
              and r.visit_id = (pg_temp.j('o2') ->> 'visit_id')::uuid
              and r.reward_text = '6 punches = 1 free drink'
              and r.expires_at = now() + interval '90 days' and r.redeemed_at is null),
  3::bigint, 'overflow: each reward has the brand, issuing café, visit and reward text, and expires in 90 days');
select is((select count(distinct reward_id) from public.punch_ledger
            where user_id = pg_temp.uid(15) and reason = 'card_full'), 3::bigint,
  'overflow: each full card is tied to its own reward');
select ok(exists (
    select 1 from public.flags f
     where f.kind = 'large_order' and f.status = 'open' and f.visit_id = (pg_temp.j('o2') ->> 'visit_id')::uuid
       and f.cafe_id = pg_temp.cafe(1) and f.user_id = pg_temp.uid(15) and f.staff_id = pg_temp.staff(1)
       and f.detail = '{"drinks": 15}'::jsonb),
  'flag: a 15 drink scan is flagged for the Caffe team');

select pg_temp.keep('o3', pg_temp.rec('tok-a2', 15, 5, 1));
select ok((select cafe_id from public.rewards where id = (pg_temp.j('o3') -> 'rewards_created' -> 0 ->> 'id')::uuid) = pg_temp.cafe(2)
      and (pg_temp.j('o3') -> 'card' ->> 'punches')::int = 0
      and (pg_temp.j('o3') -> 'card' ->> 'rewards_ready')::int = 4,
  'shared card: filling it at the other café issues the reward there, on the same brand card');

select pg_temp.keep('e1', pg_temp.rec('tok-a1', 16, 6));
select ok(jsonb_array_length(pg_temp.j('e1') -> 'rewards_created') = 1 and (pg_temp.j('e1') -> 'card' ->> 'punches')::int = 0,
  'card: exactly full makes one reward and an empty new card');

-- =============================================================================
-- Flags and the drinks limit
-- =============================================================================
select pg_temp.keep('f1', pg_temp.rec('tok-a1', 18, 10));
select ok(not exists (select 1 from public.flags where user_id = pg_temp.uid(18)), 'flag: 10 drinks are not flagged');
select pg_temp.keep('f2', pg_temp.rec('tok-a1', 18, 11, -1));
select ok(exists (select 1 from public.flags where visit_id = (pg_temp.j('f2') ->> 'visit_id')::uuid
                                              and detail = '{"drinks": 11}'::jsonb),
  'flag: more than 10 drinks adds a flag');

select pg_temp.put('counts_before_limit', pg_temp.counts());
select is(pg_temp.rec('tok-b1', 17, 6), '{"status": "too_many_drinks", "max_drinks": 5}'::jsonb,
  'limit: more than the brand''s drinks per scan is refused');
select is(pg_temp.rec('tok-a1', 17, 21, -1), '{"status": "too_many_drinks", "max_drinks": 20}'::jsonb,
  'limit: never more than 20');
select is(pg_temp.counts(), pg_temp.got('counts_before_limit'), 'limit: a refused scan writes nothing');
select throws_ok($$ select pg_temp.rec('tok-a1', 17, 0, 1) $$, '22023', null, 'limit: 0 drinks is an error until events');
select throws_ok($$ select public.staff_record_visit('tok-a1', pg_temp.pass(17, 1), null) $$, '22023', null,
  'limit: missing drinks is an error');
select throws_ok(
  format($$ insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window) values (%L, %L, %L, 0, 5) $$,
         pg_temp.uid(17), pg_temp.cafe(1), pg_temp.staff(1)),
  '23514', null, 'table: a visit with 0 drinks needs an event');

select pg_temp.keep('b5', pg_temp.rec('tok-b1', 17, 5));
select is(pg_temp.j('b5') ->> 'status', 'recorded', 'limit: up to the brand''s limit is fine');
select ok(exists (select 1 from public.visits where id = (pg_temp.j('b5') ->> 'visit_id')::uuid
                                              and cafe_id = pg_temp.cafe(3) and staff_id = pg_temp.staff(7))
      and (select punches from public.cards where user_id = pg_temp.uid(17) and brand_id = pg_temp.brand(2)) = 5
      and not exists (select 1 from public.cards where user_id = pg_temp.uid(17) and brand_id = pg_temp.brand(1)),
  'shift: a shift at another café records there, by its own staff member, on that brand''s card');

-- =============================================================================
-- Staff cannot earn at their own café (or its brand's other cafés)
-- =============================================================================
select pg_temp.put('counts_before_staff', pg_temp.counts());
select is(pg_temp.rec('tok-a1', 4, 1), '{"status": "staff_here"}'::jsonb,
  'staff: a barista with an account cannot earn at their own café');
select is(pg_temp.rec('tok-a1', 8, 1), '{"status": "staff_here"}'::jsonb,
  'staff: the owner cannot earn at their own café');
select is(pg_temp.rec('tok-a1', 5, 1), '{"status": "staff_here"}'::jsonb,
  'staff: staff at another café of the brand cannot earn on its shared card');
select is(pg_temp.counts(), pg_temp.got('counts_before_staff'), 'staff: a refusal writes nothing');
select is(pg_temp.rec('tok-a1', 6, 1) ->> 'status', 'recorded', 'staff: staff of another brand earn here like anyone');
select is(pg_temp.rec('tok-a1', 7, 1) ->> 'status', 'recorded', 'staff: removed staff earn again');

-- =============================================================================
-- Shifts and passes that are not valid
-- =============================================================================
select throws_ok($$ select pg_temp.rec('tok-expired', 19, 1) $$, 'CF003', null, 'record: an expired shift is refused');
select throws_ok($$ select pg_temp.rec('tok-ended', 19, 1) $$, 'CF003', null, 'record: an ended shift is refused');
select throws_ok($$ select pg_temp.rec('tok-removed', 19, 1) $$, 'CF003', null,
  'record: a shift whose staff member was removed is refused');
select throws_ok($$ select public.staff_record_visit(null, pg_temp.pass(19), 1) $$, 'CF003', null,
  'record: no shift token is refused');
select is(pg_temp.rec('tok-a1', 3, 1), '{"status": "invalid_pass", "reason": "device"}'::jsonb,
  'record: a revoked device is refused');
select is(pg_temp.rec('tok-a1', 19, 1, -2), '{"status": "invalid_pass", "reason": "code"}'::jsonb,
  'record: an old code is refused');
select is(pg_temp.rows_for(19) + pg_temp.rows_for(3), 0::bigint, 'record: refused passes and shifts write nothing');

-- =============================================================================
-- Seasons are per city
-- =============================================================================
select pg_temp.keep('i1', pg_temp.rec('tok-c1', 19, 1));
select ok(exists (select 1 from public.xp_ledger x join public.seasons s on s.id = x.season_id
                   where x.user_id = pg_temp.uid(19) and x.city = 'Islamabad' and s.city = 'Islamabad'
                     and s.starts_at = pg_temp.month_start()),
  'season: XP goes to the season of the café''s city');
select is((select count(*) from public.seasons where starts_at = pg_temp.month_start()), 2::bigint,
  'season: one per city per month, created once');

-- =============================================================================
-- anon records with a live shift token
-- =============================================================================
select pg_temp.login_anon();
select is(public.staff_record_visit('tok-a1', pg_temp.got('p20'), 1) ->> 'status', 'recorded',
  'anon: records with a live shift token');
select pg_temp.as_postgres();

-- =============================================================================
-- Row-level security: customers read their own, staff their café's visits
-- =============================================================================
select pg_temp.put('cafe1_visits', (select count(*) from public.visits where cafe_id = pg_temp.cafe(1))::text);
select pg_temp.put('u06_visible', (select count(*) from public.visits
                                    where cafe_id = pg_temp.cafe(3) or user_id = pg_temp.uid(6))::text);
select pg_temp.put('all_visits', (select count(*) from public.visits)::text);
select pg_temp.put('all_flags', (select count(*) from public.flags)::text);

select pg_temp.login(pg_temp.uid(1));
select ok((select count(*) = 3 and bool_and(user_id = pg_temp.uid(1)) from public.visits),
  'customer: reads only their own visits');
select ok((select count(*) = 1 and bool_and(user_id = pg_temp.uid(1)) from public.cards),
  'customer: reads only their own card');
select ok((select count(*) = 3 and bool_and(user_id = pg_temp.uid(1)) from public.punch_ledger),
  'customer: reads only their own punches');
select ok((select count(*) = 3 and bool_and(user_id = pg_temp.uid(1)) from public.xp_ledger),
  'customer: reads only their own XP');
select ok((select count(*) = 1 and bool_and(user_id = pg_temp.uid(1) and xp = 70) from public.season_totals),
  'customer: reads only their own season total');
select is((select count(*) from public.rewards), 0::bigint, 'customer: reads no one else''s rewards');
select is((select count(*) from public.flags), 0::bigint, 'customer: reads no flags');
select ok((select count(*) > 0 from public.seasons), 'customer: reads seasons');
select throws_ok(
  format($$ insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window) values (%L, %L, %L, 1, 9) $$,
         pg_temp.uid(1), pg_temp.cafe(1), pg_temp.staff(1)),
  '42501', null, 'customer: cannot write visits');
select throws_ok($$ update public.cards set punches = 5 $$, '42501', null, 'customer: cannot change a card');
select throws_ok($$ delete from public.rewards $$, '42501', null, 'customer: cannot delete rewards');

select pg_temp.login(pg_temp.uid(2));
select is((select count(*) from public.rewards), 4::bigint, 'customer: reads their own rewards, all of them');

select pg_temp.login(pg_temp.uid(4));
select is((select count(*) from public.visits)::text, pg_temp.got('cafe1_visits'),
  'barista with an account: reads their café''s visits');
select ok(not exists (select 1 from public.visits where cafe_id <> pg_temp.cafe(1)),
  'barista with an account: not other cafés'' visits');
select is((select count(*) from public.cards), 0::bigint, 'barista with an account: reads no customer''s card');

select pg_temp.login(pg_temp.uid(8));
select is((select count(*) from public.visits)::text, pg_temp.got('cafe1_visits'), 'owner: reads their café''s visits');

select pg_temp.login(pg_temp.uid(6));
select is((select count(*) from public.visits)::text, pg_temp.got('u06_visible'),
  'staff at another café: that café''s visits and their own, not this café''s');

select pg_temp.login(pg_temp.uid(9));
select is((select count(*) from public.visits)::text, pg_temp.got('all_visits'), 'admin: reads every visit');
select is((select count(*) from public.flags)::text, pg_temp.got('all_flags'), 'admin: reads every flag');

select pg_temp.login_anon();
select throws_ok($$ select * from public.visits $$, '42501', null, 'anon: cannot read visits');
select throws_ok($$ select * from public.cards $$, '42501', null, 'anon: cannot read cards');
select throws_ok($$ select * from private.visit_results $$, '42501', null, 'anon: cannot read stored results');
select ok((select count(*) > 0 from public.seasons), 'anon: reads seasons');
select pg_temp.as_postgres();

-- =============================================================================
-- The ledgers are append-only; an account takes its rows with it
-- =============================================================================
select throws_ok(format($$ update public.punch_ledger set delta = 99 where user_id = %L $$, pg_temp.uid(1)),
  '55000', null, 'append-only: punch ledger rows cannot change');
select throws_ok(format($$ delete from public.punch_ledger where user_id = %L $$, pg_temp.uid(1)),
  '55000', null, 'append-only: punch ledger rows cannot be deleted');
select throws_ok(format($$ update public.xp_ledger set delta = 1000 where user_id = %L $$, pg_temp.uid(1)),
  '55000', null, 'append-only: XP ledger rows cannot change');
select throws_ok(format($$ delete from public.xp_ledger where user_id = %L $$, pg_temp.uid(1)),
  '55000', null, 'append-only: XP ledger rows cannot be deleted');
select lives_ok(format($$ delete from auth.users where id = %L $$, pg_temp.uid(15)),
  'deleting an account removes its visits, ledgers, cards and rewards with it');
select ok(pg_temp.rows_for(15) = 0
      and exists (select 1 from public.flags where user_id is null and detail = '{"drinks": 15}'::jsonb),
  'deleted account: nothing of theirs is left; the flag stays, without them');

select * from finish();
rollback;
