-- What the second reading of the server left open: one phone per person, shifts that end with a new
-- PIN or a removal, no name for a former organiser, one notice a day for asking again, and check-ins
-- of the month that are counted as they happen. The daily job is in 31 and 35. Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Helpers -------------------------------------------------------------------
create function pg_temp.id(kind text, n int) returns uuid language sql immutable as $$
  select (kind || '440000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n int) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create table pg_temp.kept (k text primary key, v text);
grant all on pg_temp.kept to anon, authenticated;
create function pg_temp.got(p_k text) returns text language sql stable as $$ select v from pg_temp.kept where k = p_k $$;
create function pg_temp.login(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
-- Opens a shift for a staff member on a counter phone and keeps its token.
create function pg_temp.unlock(p_phone text, n int, p_pin text, p_keep text) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.counter_unlock(pg_temp.got(p_phone), pg_temp.id('f1', n), p_pin);
  if r.shift_token is not null then
    insert into pg_temp.kept values (p_keep, r.shift_token);
  end if;
  return r.status;
end $$;
-- 'open', or why not.
create function pg_temp.shift(p_keep text) returns text language plpgsql as $$
begin
  perform * from public.counter_shift(pg_temp.got(p_keep));
  return 'open';
exception when others then
  return sqlstate;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
-- Keeps the text of a phone's code of this moment.
create function pg_temp.keep_pass(p_keep text, p_device text) returns void language sql as $$
  insert into pg_temp.kept
  select p_keep, 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()))
    from private.device_secrets s where s.device_id = pg_temp.got(p_device)::uuid
$$;

-- Fixtures (as postgres) ------------------------------------------------------
-- 1 owns café 1, 2 to 4 are customers, 5 is on the team, 6 once owned café 1, 7 to 9 run a community.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230044000' || lpad(n::text, 2, '0') from generate_series(1, 12) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users u set display_name = 'Account ' || n from generate_series(1, 12) n where u.id = pg_temp.uid(n);
insert into public.admins (user_id) values (pg_temp.uid(5));
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b1', 1), 'Follow Brand', 6, '6 punches = 1 free drink');
-- 11 live cafés in one area, so that three of them are popular, and one in another.
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Follow Café ' || lpad(n::text, 2, '0'),
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography,
       case when n <= 11 then 'Follow Area' else 'Other Area' end, 'Followton', 'live'
  from generate_series(1, 12) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, removed_at) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), pg_temp.uid(1), 'Owner', 'owner', null),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 1), null, 'Bilal', 'barista', null),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 1), null, 'Sana', 'barista', null),
  (pg_temp.id('f1', 6), pg_temp.id('c1', 1), pg_temp.uid(6), 'Past owner', 'owner', now());
insert into private.staff_pins (cafe_staff_id, pin_hash)
select pg_temp.id('f1', n), extensions.crypt('100' || n, extensions.gen_salt('bf', 4)) from generate_series(1, 3) n;

-- One phone per person -----------------------------------------------------------------
select pg_temp.login(2);
insert into pg_temp.kept select 'old', device_id::text from public.register_device_on_sign_in('android');
select isnt(pg_temp.got('old'), null, 'phone: a customer''s registers when they sign in');
select pg_temp.login(3);
insert into pg_temp.kept select 'other', device_id::text from public.register_device_on_sign_in('ios');
select pg_temp.login(1);
insert into pg_temp.kept select 'owners', device_id::text from public.register_device('android');
insert into pg_temp.kept
select 'phone1', counter_secret from public.register_counter_device(pg_temp.id('c1', 1));
insert into pg_temp.kept
select 'phone2', counter_secret from public.register_counter_device(pg_temp.id('c1', 1));
select pg_temp.as_postgres();
update public.devices set push_token = 'token-' || id where id::text in (pg_temp.got('old'), pg_temp.got('other'));
select pg_temp.keep_pass('old pass', 'old'), pg_temp.keep_pass('other pass', 'other');
select pg_temp.login_anon();
select is(pg_temp.unlock('phone1', 2, '1002', 'bilal'), 'ok', 'a shift');
select is(public.staff_scan(pg_temp.got('bilal'), pg_temp.got('old pass')) ->> 'status', 'ok', 'phone: its code is taken');

select pg_temp.login(2);
insert into pg_temp.kept select 'new', device_id::text from public.register_device_on_sign_in('android');
select pg_temp.as_postgres();
select pg_temp.keep_pass('new pass', 'new');
select pg_temp.login_anon();
select is(public.staff_scan(pg_temp.got('bilal'), pg_temp.got('old pass')),
  '{"status": "invalid_pass", "reason": "device"}'::jsonb, 'phone: the old one''s code is refused after signing in on a new one');
select is(public.staff_record_visit(pg_temp.got('bilal'), pg_temp.got('old pass'), 1) ->> 'status', 'invalid_pass',
  'phone: and gives no punch');
select is(public.staff_redeem_reward(pg_temp.got('bilal'), pg_temp.got('old pass'), gen_random_uuid()) ->> 'status', 'invalid_pass',
  'phone: and redeems nothing');
select is(public.staff_scan(pg_temp.got('bilal'), pg_temp.got('new pass')) ->> 'status', 'ok', 'phone: the new one''s is taken');
select is(public.staff_scan(pg_temp.got('bilal'), pg_temp.got('other pass')) ->> 'status', 'ok', 'phone: nobody else''s stops');
select pg_temp.as_postgres();
select is((select format('%s %s', revoked_at is not null, coalesce(push_token, 'no token')) from public.devices where id::text = pg_temp.got('old')),
  't no token', 'phone: no push goes to the old one');
select is((select count(*) from public.devices where user_id = pg_temp.uid(2) and revoked_at is null), 1::bigint, 'phone: one is active');

-- The same phone again, after a reinstall.
select pg_temp.login(2);
insert into pg_temp.kept select 'again', device_id::text from public.register_device('android');
select pg_temp.as_postgres();
select pg_temp.keep_pass('again pass', 'again');
select pg_temp.login_anon();
select is(public.staff_scan(pg_temp.got('bilal'), pg_temp.got('again pass')) ->> 'status', 'ok', 'phone: registering again works');

-- An owner on the counter phone.
select pg_temp.login(1);
select is((select count(*) from public.register_device_on_sign_in('android')), 0::bigint, 'counter: an owner who signs in there registers no phone');
insert into pg_temp.kept
select 'phone3', counter_secret from public.register_counter_device(pg_temp.id('c1', 1));
select results_eq('select id::text from public.devices where revoked_at is null', $$ select pg_temp.got('owners') $$,
  'counter: setting it up leaves the owner''s own phone as it was');
insert into pg_temp.kept select 'owners new', device_id::text from public.register_device('ios');
select results_eq('select id::text from public.devices where revoked_at is null', $$ select pg_temp.got('owners new') $$,
  'counter: an owner''s new phone takes over when it first opens a code');
select pg_temp.login(6);
select is((select count(*) from public.register_device_on_sign_in('android')), 1::bigint, 'counter: somebody who no longer owns a café is a customer');
select pg_temp.login_anon();
select throws_ok($$ select * from public.register_device_on_sign_in('android') $$, '42501', null, 'phone: nobody signed out registers one');

-- Shifts --------------------------------------------------------------------------------
select is(pg_temp.unlock('phone2', 3, '1003', 'sana'), 'ok', 'a second shift, on another phone');
select is(pg_temp.shift('bilal') || ' ' || pg_temp.shift('sana'), 'open open', 'both are open');
select pg_temp.login(5);
select public.set_staff_pin(pg_temp.id('f1', 2), '4321');
select pg_temp.login_anon();
select is(pg_temp.shift('bilal'), 'CF003', 'shift: a new PIN ends the one opened with the old PIN');
select is(pg_temp.shift('sana'), 'open', 'shift: nobody else''s');
select is(pg_temp.unlock('phone1', 2, '1002', 'none') || ' ' || pg_temp.unlock('phone1', 2, '4321', 'bilal new'), 'wrong_pin ok',
  'shift: only the new PIN opens the next');
select pg_temp.as_postgres();
update public.cafe_staff set display_name = 'Sana J' where id = pg_temp.id('f1', 3);
select is(pg_temp.shift('sana'), 'open', 'shift: a new name does not end it');
update public.cafe_staff set removed_at = now() where id = pg_temp.id('f1', 3);
update public.cafe_staff set removed_at = null where id = pg_temp.id('f1', 3);
select is(pg_temp.shift('sana'), 'CF003', 'shift: one that ended with a removal does not come back with the person');

-- Former organisers -----------------------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Follow Readers', 'follow-readers-44', 'Book circle', 'Books', 'Follow Area', 'Every week');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(7), 'organiser', 'Zara Test'),
  (pg_temp.id('a1', 1), pg_temp.uid(8), 'co-host', 'Omar Test'),
  (pg_temp.id('a1', 1), pg_temp.uid(9), 'co-host', 'Hina Test');
insert into public.announcements (community_id, author_id, text, created_at) values
  (pg_temp.id('a1', 1), pg_temp.uid(7), 'By Zara', now() - interval '2 days'),
  (pg_temp.id('a1', 1), pg_temp.uid(9), 'By Hina', now() - interval '1 day');
delete from public.community_roles where user_id = pg_temp.uid(9);
select pg_temp.login(2);
select is((select string_agg((a ->> 'text') || ': ' || (a ->> 'author'), ', ' order by a ->> 'text')
             from jsonb_array_elements(public.community_announcements(pg_temp.id('a1', 1))) a),
  'By Hina: An organiser, By Zara: Zara Test', 'announcement: somebody who left is not named, by either name');
select pg_temp.as_postgres();

-- Asking to join again --------------------------------------------------------------------------
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval)
select pg_temp.id('e1', n), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Follow evening ' || n, now() + interval '3 days',
       now() + interval '3 days 2 hours', 8, 'confirmed', 'women', true from generate_series(1, 2) n;
create function pg_temp.told(n int) returns bigint language sql as $$
  select count(*) from public.notifications x where x.user_id = pg_temp.uid(n) and x.title like 'Someone wants to join Follow evening%'
$$;
create function pg_temp.ask(n int, e int) returns void language plpgsql as $$
begin
  perform pg_temp.login(n);
  perform public.rsvp_going(pg_temp.id('e1', e));
  perform pg_temp.as_postgres();
end $$;
create function pg_temp.cancel(n int, e int) returns void language plpgsql as $$
begin
  perform pg_temp.login(n);
  perform public.rsvp_cancel(pg_temp.id('e1', e));
  perform pg_temp.as_postgres();
end $$;
select pg_temp.ask(2, 1);
select is(pg_temp.told(7), 1::bigint, 'join: the organiser is told');
select pg_temp.cancel(2, 1), pg_temp.ask(2, 1), pg_temp.cancel(2, 1), pg_temp.ask(2, 1);
select is((select status::text from public.event_rsvps where event_id = pg_temp.id('e1', 1) and user_id = pg_temp.uid(2)), 'pending',
  'join: asking again counts');
select is(pg_temp.told(7) || ' ' || pg_temp.told(8), '1 1', 'join: but nobody is told twice in a day');
select pg_temp.ask(3, 1);
select is(pg_temp.told(7), 2::bigint, 'join: somebody else is news');
select pg_temp.ask(2, 2);
select is(pg_temp.told(7), 3::bigint, 'join: so is another event');
update public.notifications
   set source_key = replace(source_key, private.lahore_date(now())::text, (private.lahore_date(now()) - 1)::text)
 where user_id = pg_temp.uid(7);
select pg_temp.cancel(2, 1), pg_temp.ask(2, 1);
select is(pg_temp.told(7), 4::bigint, 'join: and the next day it is told again');
select ok(not exists (select 1 from public.notifications where source_key like '%' || pg_temp.uid(2) || '%' and user_id = pg_temp.uid(7)),
  'join: the notice does not say who asked');

-- Check-ins of the month ---------------------------------------------------------------------------
-- The places as every visit of the 30 whole days up to yesterday gives them, from 10 on (20270123130000). Since
-- 20270121110000 the map counts those visits itself, from the day of the card on, and no longer reads the counts by
-- month.
create function pg_temp.today() returns timestamptz language sql as $$
  select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
create function pg_temp.places_from_visits(p_city text) returns table (id uuid, place int, popular boolean) language sql as $$
  with counted as (
    select c.id, n.last_30_days,
           count(*) over (partition by c.area)::integer as in_area,
           row_number() over (partition by c.area order by n.last_30_days desc, c.id)::integer as place
      from public.cafes c
      cross join lateral (
        select count(*)::integer as last_30_days from public.visits v
         where v.cafe_id = c.id and v.undone_at is null and v.drinks > 0 and c.has_card
           and v.created_at >= pg_temp.today() - interval '30 days' and v.created_at < pg_temp.today() and v.created_at >= c.card_since
      ) n
     where c.status = 'live' and c.city = p_city
  )
  select k.id, case when k.last_30_days >= 10 then k.place end, k.last_30_days >= 10 and k.place <= 3 and k.in_area >= 10
    from counted k order by k.id
$$;
create function pg_temp.places(p_city text) returns table (id uuid, place int, popular boolean) language sql as $$
  select e.id, e.popular_place, e.is_popular from public.explore_cafes(p_city) e order by e.id
$$;
-- Every café and month whose count is not that of its visits.
create function pg_temp.wrong() returns bigint language sql as $$
  select count(*)
    from (select v.cafe_id, date_trunc('month', v.created_at at time zone 'Asia/Karachi')::date as month, count(*) as n
            from public.visits v where v.undone_at is null group by 1, 2) a
    full join (select k.cafe_id, k.month, sum(k.check_ins) as n from private.cafe_month_check_ins k group by 1, 2) b using (cafe_id, month)
   where coalesce(a.n, 0) <> coalesce(b.n, 0)
$$;
create function pg_temp.month_start() returns timestamptz language sql as $$
  select date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
create sequence pg_temp.windows;
create function pg_temp.visits(p_cafe int, p_count int, p_at timestamptz) returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
  select pg_temp.uid(4), pg_temp.id('c1', p_cafe), pg_temp.id('f1', 1), 1, nextval('pg_temp.windows'), p_at from generate_series(1, p_count)
$$;

update public.cafes set card_since = now() - interval '90 days' where city = 'Followton';
select pg_temp.visits(2, 10, now() - interval '1 day'), pg_temp.visits(3, 12, now() - interval '1 day'), pg_temp.visits(4, 11, pg_temp.today() - interval '30 days'),
       pg_temp.visits(5, 15, pg_temp.today() - interval '30 days 1 second'), pg_temp.visits(7, 15, now()), pg_temp.visits(12, 2, now() - interval '1 day');
select is(pg_temp.wrong(), 0::bigint, 'month: every count is that of the visits');
select results_eq($$ select * from pg_temp.places('Followton') $$, $$ select * from pg_temp.places_from_visits('Followton') $$,
  'month: the map says the same places as counting the visits');
select is((select string_agg(right(id::text, 2) || ' ' || place, ', ' order by place) from pg_temp.places('Followton') where popular), '03 1, 04 2, 02 3',
  'month: by visits, for 30 days up to yesterday and not a moment longer');

-- A scan and its undo.
select pg_temp.login_anon();
insert into pg_temp.kept
select 'visit', public.staff_record_visit(pg_temp.got('bilal new'), pg_temp.got('again pass'), 2) ->> 'visit_id';
select pg_temp.as_postgres();
select is((select sum(check_ins)::int from private.cafe_month_check_ins where cafe_id = pg_temp.id('c1', 1)), 1, 'month: a scan is one check-in');
select pg_temp.login_anon();
select is(public.staff_undo_visit(pg_temp.got('bilal new'), pg_temp.got('visit')::uuid) ->> 'status', 'undone', 'the scan is undone');
select pg_temp.as_postgres();
select is((select sum(check_ins)::int from private.cafe_month_check_ins where cafe_id = pg_temp.id('c1', 1)), 0, 'month: undone, it no longer counts');

-- Whatever else changes a visit.
update public.visits set created_at = pg_temp.month_start() - interval '1 day'
 where id in (select id from public.visits where cafe_id = pg_temp.id('c1', 3) limit 3);
update public.visits set cafe_id = pg_temp.id('c1', 6) where id in (select id from public.visits where cafe_id = pg_temp.id('c1', 2) limit 2);
delete from public.visits where id in (select id from public.visits where cafe_id = pg_temp.id('c1', 4) limit 1);
select is(pg_temp.wrong(), 0::bigint, 'month: moved and deleted visits keep the counts right');
select results_eq($$ select * from pg_temp.places('Followton') $$, $$ select * from pg_temp.places_from_visits('Followton') $$,
  'month: and the places');
select results_eq($$ select * from pg_temp.places('Lahore') $$, $$ select * from pg_temp.places_from_visits('Lahore') $$,
  'month: also in Lahore');

-- The row a second scan makes while the first is still being written.
insert into private.cafe_month_check_ins (cafe_id, month, check_ins)
values (pg_temp.id('c1', 9), (pg_temp.month_start() at time zone 'Asia/Karachi')::date, 40),
       (pg_temp.id('c1', 9), (pg_temp.month_start() at time zone 'Asia/Karachi')::date, 2);
select is((select place from pg_temp.places('Followton') where id = pg_temp.id('c1', 9)), null, 'month: the map counts the visits, not the counts by month');

select ok(not has_table_privilege(r, 'private.cafe_month_check_ins', 'select') and not has_table_privilege(r, 'private.cafe_month_check_ins', 'insert'),
  r || ' cannot use the counts') from (values ('anon'), ('authenticated')) x(r);
select matches((select indexdef from pg_indexes where schemaname = 'public' and indexname = 'rewards_user_id_idx'), '\(user_id\)$',
  'a person''s rewards are found by an index');

select * from finish();
rollback;
