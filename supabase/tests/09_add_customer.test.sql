-- M3 step 3: adding a customer by phone at the counter.
-- Grants (service role only), the phone rule, the check that runs before any account is made,
-- every refusal, the visit through the same core as a scan (punches, rewards, XP caps, first
-- visit, flag), the request id repeat, the daily invite limit per number and brand, a failed
-- send freeing the day's invite, undo of a phone visit, and the visit shape constraint.
begin;
create extension if not exists pgtap with schema extensions;
select plan(73);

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
  select (pg_temp.j(k) -> 'result' ->> 'visit_id')::uuid
$$;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('75000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d7500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c7500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b7500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f7500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.req(n integer) returns uuid language sql immutable as $$
  select ('a7500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- Customer n's number as a barista might type it, and as stored.
create function pg_temp.typed(n integer) returns text language sql immutable as $$
  select '+92 300 75000' || lpad(n::text, 2, '0')
$$;
create function pg_temp.e164(n integer) returns text language sql immutable as $$
  select '+9230075000' || lpad(n::text, 2, '0')
$$;
-- What the edge function does when the check says the number has no account.
create function pg_temp.make_account(n integer) returns void language sql as $$
  insert into auth.users (id, phone) values (pg_temp.uid(n), '9230075000' || lpad(n::text, 2, '0'))
$$;

create function pg_temp.chk(tok text, n integer, drinks integer, r integer) returns jsonb language sql as $$
  select public.staff_add_customer_check(tok, pg_temp.typed(n), drinks, pg_temp.req(r))
$$;
create function pg_temp.add(tok text, n integer, drinks integer, r integer) returns jsonb language sql as $$
  select public.staff_add_customer(tok, pg_temp.typed(n), drinks, pg_temp.req(r))
$$;

create function pg_temp.counts() returns text language sql as $$
  select concat_ws(',',
    (select count(*) from public.visits), (select count(*) from public.visits where undone_at is not null),
    (select count(*) from public.cards), (select coalesce(sum(punches), 0) from public.cards),
    (select count(*) from public.punch_ledger), (select count(*) from public.xp_ledger),
    (select count(*) from public.rewards), (select count(*) from public.season_totals),
    (select coalesce(sum(xp), 0) from public.season_totals), (select count(*) from public.flags),
    (select count(*) from private.add_customer_requests), (select count(*) from private.card_invites),
    (select count(*) from private.visit_results), (select count(*) from auth.users))
$$;
create function pg_temp.invite(n integer, b integer default 1) returns text language sql as $$
  select coalesce((select i.status || ':' || coalesce(i.channel, '-') from private.card_invites i
                    where i.phone = pg_temp.e164(n) and i.brand_id = pg_temp.brand(b)), 'none')
$$;

grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- Fixtures (as postgres) ------------------------------------------------------
-- Brand 1 is a chain (cafés 1 and 2, 6 slots). Brand 2 has café 3 and at most 4 drinks a scan.
-- Customers: 1 has the app; 2 signed out (device revoked); 3 has an account and never had the
-- app; 5 is Hina, a barista at café 2 with the app. Numbers 11 to 16 have no account yet.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230075000' || lpad(n::text, 2, '0') from unnest(array[1, 2, 3, 5]) n;
update public.users set display_name = 'Sara Khan' where id = pg_temp.uid(3);

insert into public.devices (id, user_id, platform, revoked_at) values
  (pg_temp.dev(1), pg_temp.uid(1), 'android', null),
  (pg_temp.dev(2), pg_temp.uid(2), 'android', now()),
  (pg_temp.dev(5), pg_temp.uid(5), 'android', null);

insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  (pg_temp.brand(1), 'Chain Brand', 6, '6 punches = 1 free drink', 20),
  (pg_temp.brand(2), 'Small Brand', 8, '8 punches = 1 free drink', 4);

insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.cafe(1), pg_temp.brand(1), 'Chain Gulberg',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live'),
  (true, pg_temp.cafe(2), pg_temp.brand(1), 'Chain DHA',
   extensions.st_point(74.40, 31.46, 4326)::extensions.geography, 'DHA Phase 5', 'Lahore', 'live'),
  (true, pg_temp.cafe(3), pg_temp.brand(2), 'Small Café',
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live');

insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.staff(1), pg_temp.cafe(1), null, 'Bilal', 'barista'),
  (pg_temp.staff(5), pg_temp.cafe(2), pg_temp.uid(5), 'Hina', 'barista'),
  (pg_temp.staff(7), pg_temp.cafe(3), null, 'Zoya', 'barista');

insert into public.counter_devices (id, cafe_id) values
  ('e7500000-0000-4000-8000-000000000001', pg_temp.cafe(1)),
  ('e7500000-0000-4000-8000-000000000002', pg_temp.cafe(2)),
  ('e7500000-0000-4000-8000-000000000003', pg_temp.cafe(3));

insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-a1'), 'e7500000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-a2'), 'e7500000-0000-4000-8000-000000000002', pg_temp.cafe(2), pg_temp.staff(5), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-b1'), 'e7500000-0000-4000-8000-000000000003', pg_temp.cafe(3), pg_temp.staff(7), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-expired'), 'e7500000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now() - interval '13 hours', now() - interval '1 hour');

-- =============================================================================
-- Grants: only the edge function (service role) calls these.
-- =============================================================================
select ok(not has_function_privilege('anon', 'public.staff_add_customer_check(text, text, integer, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.staff_add_customer_check(text, text, integer, uuid)', 'execute'),
  'grants: anon and signed-in users cannot call staff_add_customer_check');
select ok(not has_function_privilege('anon', 'public.staff_add_customer(text, text, integer, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.staff_add_customer(text, text, integer, uuid)', 'execute'),
  'grants: anon and signed-in users cannot call staff_add_customer');
select ok(not has_function_privilege('anon', 'public.staff_add_customer_invited(uuid, boolean, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.staff_add_customer_invited(uuid, boolean, text)', 'execute'),
  'grants: anon and signed-in users cannot call staff_add_customer_invited');
select ok(has_function_privilege('service_role', 'public.staff_add_customer_check(text, text, integer, uuid)', 'execute')
      and has_function_privilege('service_role', 'public.staff_add_customer(text, text, integer, uuid)', 'execute')
      and has_function_privilege('service_role', 'public.staff_add_customer_invited(uuid, boolean, text)', 'execute'),
  'grants: the service role can call all three');
select ok(not has_table_privilege('anon', 'private.card_invites', 'select')
      and not has_table_privilege('authenticated', 'private.card_invites', 'select')
      and not has_table_privilege('authenticated', 'private.add_customer_requests', 'select'),
  'grants: the invite and request tables are private');

-- =============================================================================
-- The phone rule
-- =============================================================================
select is(private.pk_mobile('+92 300 1234567'), '+923001234567', 'phone: +92 with spaces');
select is(private.pk_mobile('0300-1234567'), '+923001234567', 'phone: local 0300 with a dash');
select is(private.pk_mobile('3001234567'), '+923001234567', 'phone: the 10 digits alone');
select is(private.pk_mobile('923001234567'), '+923001234567', 'phone: 92 without the plus (the auth format)');
select is(private.pk_mobile('0092 (300) 123.4567'), '+923001234567', 'phone: 0092, brackets and dots');
select is(private.pk_mobile('+92 0300 1234567'), '+923001234567', 'phone: +92 followed by the local 0');
select ok(private.pk_mobile('+92 400 1234567') is null and private.pk_mobile('0300 123456') is null
      and private.pk_mobile('0300 12345678') is null and private.pk_mobile('+44 7700 900123') is null
      and private.pk_mobile('03001234567x') is null and private.pk_mobile('') is null
      and private.pk_mobile(null) is null and private.pk_mobile('+1 300 1234567') is null,
  'phone: landlines, wrong lengths, other countries, letters and empty are refused');

-- =============================================================================
-- The check: before anything is created
-- =============================================================================
select pg_temp.put('counts0', pg_temp.counts());

select throws_ok($$ select pg_temp.chk('tok-nope', 11, 1, 1) $$, 'CF003', null,
  'check: an unknown shift token is refused first');
select throws_ok($$ select public.staff_add_customer_check('tok-expired', 'not a number', 1, gen_random_uuid()) $$,
  'CF003', null, 'check: an ended shift is refused before the number is even looked at');
select throws_ok($$ select pg_temp.chk('tok-a1', 11, 0, 1) $$, '22023', null, 'check: 0 drinks is an error');
select throws_ok($$ select public.staff_add_customer_check('tok-a1', '03007500011', 1, null) $$, '22023', null,
  'check: a request id is required');

select is(public.staff_add_customer_check('tok-a1', '0300 75000', 1, pg_temp.req(1)),
  '{"status": "invalid_phone"}'::jsonb, 'check: invalid_phone');
select is(pg_temp.chk('tok-a1', 11, 2, 1),
  jsonb_build_object('status', 'ok', 'user_id', null, 'phone', pg_temp.e164(11)),
  'check: a new number is ok, with no account yet and the number as stored');
select is(pg_temp.chk('tok-a1', 1, 2, 1), '{"status": "has_app"}'::jsonb,
  'check: has_app when the account is signed in on a phone');
select is(pg_temp.chk('tok-a1', 5, 2, 1), '{"status": "staff_here"}'::jsonb,
  'check: staff_here for staff of another café of the brand, before has_app');
select is(pg_temp.chk('tok-b1', 5, 2, 1), '{"status": "has_app"}'::jsonb,
  'check: staff of another brand are customers there (has_app, since Hina has the app)');
select is(pg_temp.chk('tok-a1', 2, 2, 1),
  jsonb_build_object('status', 'ok', 'user_id', pg_temp.uid(2), 'phone', pg_temp.e164(2)),
  'check: a signed-out account (device revoked) can be added');
select is(pg_temp.chk('tok-b1', 3, 5, 1), '{"status": "too_many_drinks", "max_drinks": 4}'::jsonb,
  'check: too_many_drinks above the brand''s limit');
select is(pg_temp.counts(), pg_temp.got('counts0'), 'check: writes nothing');

-- =============================================================================
-- Add: a new customer
-- =============================================================================
select throws_ok($$ select pg_temp.add('tok-a1', 11, 2, 1) $$, 'P0002', null,
  'add: refused while the number has no account (the function creates it first)');
select throws_ok($$ select pg_temp.add('tok-expired', 11, 2, 1) $$, 'CF003', null,
  'add: an ended shift is refused');

select pg_temp.make_account(11);
select is((select u.phone from public.users u where u.id = pg_temp.uid(11)), pg_temp.e164(11),
  'add: the auth trigger made the customer''s row with the number in E.164');

select pg_temp.keep('a1', pg_temp.add('tok-a1', 11, 2, 1));
select is(pg_temp.j('a1') - 'result', jsonb_build_object(
    'invite_due', true, 'brand_name', 'Chain Brand', 'phone', pg_temp.e164(11)),
  'add: the first add of the day is due an invite, with the brand name for it');
select is((pg_temp.j('a1') -> 'result') - 'visit_id' - 'card' - 'rewards_created', jsonb_build_object(
    'status', 'added', 'repeat', false, 'customer', jsonb_build_object('phone', pg_temp.e164(11)),
    'drinks', 2, 'punches_added', 2, 'xp_added', 60, 'xp', '{"drinks": 20, "first_visit": 40}'::jsonb,
    'invite_sent', false),
  'add: added, with the number (not a name), punches, XP and invite_sent false so far');
select ok((pg_temp.j('a1') -> 'result' -> 'card' ->> 'punches')::int = 2
      and pg_temp.j('a1') -> 'result' -> 'card' ->> 'brand_name' = 'Chain Brand'
      and pg_temp.j('a1') -> 'result' -> 'rewards_created' = '[]'::jsonb,
  'add: the card has today''s punches on it');
select ok(exists (select 1 from public.visits v
                   where v.id = pg_temp.vid('a1') and v.method = 'phone' and v.code_window is null
                     and v.device_id is null and v.user_id = pg_temp.uid(11) and v.cafe_id = pg_temp.cafe(1)
                     and v.staff_id = pg_temp.staff(1) and v.drinks = 2 and v.undone_at is null),
  'add: the visit is marked phone, with no code window or device, and records the barista');
select ok(exists (select 1 from public.punch_ledger p
                   where p.visit_id = pg_temp.vid('a1') and p.delta = 2 and p.reason = 'visit'
                     and p.staff_id = pg_temp.staff(1) and p.brand_id = pg_temp.brand(1)),
  'add: the punches are in the ledger with the barista');
select is((select array_agg(x.source || ':' || x.delta order by x.source) from public.xp_ledger x
            where x.visit_id = pg_temp.vid('a1')),
  array['first_visit:40', 'visit:20'], 'add: XP for the drinks and the first visit');
select is((select t.xp from public.season_totals t where t.user_id = pg_temp.uid(11)), 60,
  'add: the season total');
select is(pg_temp.invite(11), 'sending:-', 'add: the day''s invite is claimed for the number and brand');
select ok(exists (select 1 from private.card_invites i
                   where i.phone = pg_temp.e164(11) and i.visit_id = pg_temp.vid('a1')
                     and i.day = (now() at time zone 'Asia/Karachi')::date),
  'add: the invite is for today in Lahore and this visit');
select ok(exists (select 1 from private.add_customer_requests q
                   where q.cafe_id = pg_temp.cafe(1) and q.request_id = pg_temp.req(1)
                     and q.visit_id = pg_temp.vid('a1')),
  'add: the request id is kept for this café');

-- Repeat of the same request.
select pg_temp.put('counts1', pg_temp.counts());
select pg_temp.keep('a1r', pg_temp.add('tok-a1', 11, 2, 1));
select is(pg_temp.j('a1r'), jsonb_build_object(
    'result', pg_temp.j('a1') -> 'result' || '{"repeat": true}'::jsonb, 'invite_due', false),
  'repeat: the first result with repeat true, and no second invite');
select is(pg_temp.chk('tok-a1', 11, 2, 1), pg_temp.j('a1') -> 'result' || '{"repeat": true}'::jsonb,
  'repeat: the check returns the first result too, so nothing is created again');
select is(pg_temp.counts(), pg_temp.got('counts1'), 'repeat: writes nothing');

-- The invite went out.
select is(public.staff_add_customer_invited(pg_temp.vid('a1'), true, 'whatsapp'),
  pg_temp.j('a1') -> 'result' || '{"invite_sent": true}'::jsonb,
  'invited: returns the result with invite_sent true');
select is(pg_temp.invite(11), 'sent:whatsapp', 'invited: the invite is marked sent, with its channel');
select is(pg_temp.add('tok-a1', 11, 2, 1) -> 'result' ->> 'invite_sent', 'true',
  'invited: a repeat now says invite_sent true');
select is(public.staff_add_customer_invited(pg_temp.vid('a1'), false, null), null,
  'invited: nothing to update once the invite is settled');
select is(pg_temp.invite(11), 'sent:whatsapp', 'invited: a late failure report changes nothing');

-- The customer installs the app afterwards.
insert into public.devices (id, user_id, platform) values (pg_temp.dev(11), pg_temp.uid(11), 'ios');
select is(pg_temp.add('tok-a1', 11, 2, 1) -> 'result' ->> 'status', 'added',
  'repeat: still the first result after the customer gets the app');
select is(pg_temp.add('tok-a1', 11, 2, 2) -> 'result', '{"status": "has_app"}'::jsonb,
  'has_app: a new add once the customer has the app');
delete from public.devices where id = pg_temp.dev(11);

-- =============================================================================
-- The daily invite limit: one message per number per brand per day.
-- =============================================================================
-- The same request id at café 2 is a different request (ids are per café).
select pg_temp.keep('a2', pg_temp.add('tok-a2', 11, 1, 1));
select ok(pg_temp.j('a2') -> 'result' ->> 'status' = 'added' and pg_temp.j('a2') -> 'result' ->> 'repeat' = 'false'
      and pg_temp.vid('a2') <> pg_temp.vid('a1'),
  'request ids are per café: the same id at café 2 is a new add');
select is(pg_temp.j('a2') ->> 'invite_due', 'false',
  'limit: no second invite for the number at the same brand today');
select ok((pg_temp.j('a2') -> 'result' -> 'card' ->> 'punches')::int = 3
      and (pg_temp.j('a2') -> 'result' ->> 'xp_added')::int = 50,
  'add: the chain''s shared card, and the first-visit bonus at the second café');
select is(pg_temp.add('tok-b1', 11, 1, 1) ->> 'invite_due', 'true',
  'limit: another brand may invite the same number today');

-- A send that is still going blocks a second one.
select pg_temp.make_account(12);
select is(pg_temp.add('tok-a1', 12, 1, 3) ->> 'invite_due', 'true', 'limit: number 12 is due');
select is(pg_temp.add('tok-a2', 12, 1, 4) ->> 'invite_due', 'false', 'limit: not while the first is sending');

-- A failed send sent nothing, so a later add that day may try again.
select pg_temp.make_account(13);
select pg_temp.keep('f1', pg_temp.add('tok-a1', 13, 1, 5));
select is(public.staff_add_customer_invited(pg_temp.vid('f1'), false, null) ->> 'invite_sent', 'false',
  'failed send: the customer is still added, with invite_sent false');
select ok(pg_temp.invite(13) = 'failed:-' and exists (
            select 1 from public.visits v where v.id = pg_temp.vid('f1') and v.undone_at is null),
  'failed send: the invite is marked failed and the visit stands');
select pg_temp.keep('f2', pg_temp.add('tok-a2', 13, 1, 6));
select is(pg_temp.j('f2') ->> 'invite_due', 'true', 'failed send: the next add that day tries again');
select ok(public.staff_add_customer_invited(pg_temp.vid('f2'), true, 'sms') ->> 'invite_sent' = 'true'
      and pg_temp.invite(13) = 'sent:sms',
  'failed send: the retry went out');
select is(pg_temp.add('tok-a1', 13, 1, 7) ->> 'invite_due', 'false', 'failed send: and then the limit holds');

-- =============================================================================
-- Refusals at the add, and the same rules as a scan
-- =============================================================================
select pg_temp.put('counts2', pg_temp.counts());
select is(pg_temp.add('tok-a1', 1, 1, 8), '{"result": {"status": "has_app"}, "invite_due": false}'::jsonb,
  'add: has_app');
select is(pg_temp.add('tok-a1', 5, 1, 8), '{"result": {"status": "staff_here"}, "invite_due": false}'::jsonb,
  'add: staff_here');
select is(pg_temp.add('tok-b1', 3, 5, 8),
  '{"result": {"status": "too_many_drinks", "max_drinks": 4}, "invite_due": false}'::jsonb,
  'add: too_many_drinks');
select is(public.staff_add_customer('tok-a1', '+92 3OO 7500003', 1, pg_temp.req(8)),
  '{"result": {"status": "invalid_phone"}, "invite_due": false}'::jsonb, 'add: invalid_phone');
select is(pg_temp.counts(), pg_temp.got('counts2'), 'add: refusals write nothing');

-- Customer 3 (an existing account without the app): the daily XP caps across adds.
select pg_temp.keep('c1', pg_temp.add('tok-a1', 3, 3, 9));
select pg_temp.keep('c2', pg_temp.add('tok-a1', 3, 2, 10));
select ok(pg_temp.j('c1') -> 'result' -> 'xp' = '{"drinks": 30, "first_visit": 40}'::jsonb
      and pg_temp.j('c2') -> 'result' -> 'xp' = '{"drinks": 0, "first_visit": 0}'::jsonb,
  'rules: 3 drinks a day earn XP and the first-visit bonus comes once');
select is(pg_temp.j('c1') -> 'result' -> 'customer', jsonb_build_object('phone', pg_temp.e164(3)),
  'add: an account with a name still shows only the number typed');

-- A full card becomes a reward, the rest carry on.
select pg_temp.keep('c3', pg_temp.add('tok-a1', 3, 4, 11));
select ok(jsonb_array_length(pg_temp.j('c3') -> 'result' -> 'rewards_created') = 1
      and (pg_temp.j('c3') -> 'result' -> 'card' ->> 'punches')::int = 3
      and (pg_temp.j('c3') -> 'result' -> 'card' ->> 'rewards_ready')::int = 1,
  'rules: 5 + 4 punches on 6 slots make a reward and leave 3');

-- Large orders are flagged.
select pg_temp.make_account(14);
select pg_temp.keep('big', pg_temp.add('tok-a1', 14, 11, 12));
select ok(exists (select 1 from public.flags f
                   where f.visit_id = pg_temp.vid('big') and f.kind = 'large_order'
                     and f.staff_id = pg_temp.staff(1) and f.detail = '{"drinks": 11}'::jsonb),
  'rules: more than 10 drinks is flagged');

-- =============================================================================
-- Undo a phone visit
-- =============================================================================
select is(public.staff_undo_visit('tok-a1', pg_temp.vid('c3')) ->> 'status', 'undone',
  'undo: a phone visit can be undone like any visit');
select ok((private.card_state(pg_temp.uid(3), pg_temp.brand(1)) ->> 'punches')::int = 5
      and (private.card_state(pg_temp.uid(3), pg_temp.brand(1)) ->> 'rewards_ready')::int = 0,
  'undo: the card is put back and the reward voided');
select ok(pg_temp.add('tok-a1', 3, 4, 11) = '{"result": {"status": "undone"}, "invite_due": false}'::jsonb
      and pg_temp.chk('tok-a1', 3, 4, 11) = '{"status": "undone"}'::jsonb,
  'undo: a repeat of the undone request says undone and adds nothing');

-- =============================================================================
-- The service role, as the edge function calls it
-- =============================================================================
select pg_temp.make_account(15);
select set_config('role', 'service_role', true);
select is(public.staff_add_customer('tok-a1', pg_temp.typed(15), 1, pg_temp.req(13)) -> 'result' ->> 'status', 'added',
  'service role: can add');
select pg_temp.as_postgres();

-- =============================================================================
-- Visit shape
-- =============================================================================
select throws_ok($$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window)
  values (pg_temp.uid(3), pg_temp.cafe(1), pg_temp.staff(1), 1, 'pass', null) $$,
  '23514', null, 'shape: a pass visit needs its code window');
select throws_ok($$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window)
  values (pg_temp.uid(3), pg_temp.cafe(1), pg_temp.staff(1), 1, 'phone', 12345) $$,
  '23514', null, 'shape: a phone visit has no code window');

select * from finish();
rollback;
