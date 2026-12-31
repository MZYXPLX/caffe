-- The barista's scan at an event: attendance only for a verified person who may come, with a place or a free
-- walk-in place. Everybody else gets their punches, and the counter reads one reason for all of them.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('07000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '0700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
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
-- One value as person n; 0 is signed out.
create function pg_temp.as_person(n integer, q text) returns text language plpgsql as $$
declare v text;
begin
  if n = 0 then perform pg_temp.login_anon(); else perform pg_temp.login(n); end if;
  begin
    execute q into v;
  exception when others then
    get stacked diagnostics v = pg_exception_detail;
    v := sqlstate || ' ' || coalesce(nullif(v, ''), sqlerrm);
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;
create function pg_temp.verify(n integer, woman boolean) returns void language sql as $$
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', woman, 8, now(), now(), woman)
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- People: 1 not verified, 2 a verified man, 3 a verified woman, 4 the organiser (a verified man), 5 the
-- co-host, who is not verified, 6 a barista of the host café with an account, not verified, 7 a verified
-- woman who was banned, 8 the host café's owner, 9 an admin, 11 to 14 more men, 21 to 24 more women.
insert into auth.users (id, phone)
select pg_temp.uid(n), '923007000' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '07000000-%';
select pg_temp.verify(n, false) from unnest(array[2, 4, 11, 12, 13, 14]) n;
select pg_temp.verify(n, true) from unnest(array[3, 7, 21, 22, 23, 24]) n;
update auth.users set banned_until = now() + interval '100 years' where id = pg_temp.uid(7);
insert into public.admins (user_id) values (pg_temp.uid(9));

insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink'),
  (pg_temp.id('b', 2), 'Second Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status) values
  (true, pg_temp.id('c', 1), pg_temp.id('b', 1), 'Lantern Coffee House', 'Lantern',
   extensions.st_point(74.3417, 31.5133, 4326)::extensions.geography, 'Gulberg III', '12-B, Copperfield Road, Gulberg III', 'live'),
  (true, pg_temp.id('c', 2), pg_temp.id('b', 2), 'Quince Café', null,
   extensions.st_point(74.40, 31.47, 4326)::extensions.geography, 'DHA Phase 5', '4 Willow Lane, DHA Phase 5', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Bilal', 'barista', null),
  (pg_temp.id('f', 2), pg_temp.id('c', 1), 'Hina', 'barista', pg_temp.uid(6)),
  (pg_temp.id('f', 3), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(8));
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-07', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Organiser'),
  (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host');

insert into public.devices (id, user_id, platform)
select pg_temp.id('d', n), pg_temp.uid(n), 'android' from generate_series(1, 24) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.id('d', n), extensions.gen_random_bytes(20) from generate_series(1, 24) n;
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('7', 1), pg_temp.id('c', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
values (private.secret_digest('tok-07'), pg_temp.id('7', 1), pg_temp.id('c', 1), pg_temp.id('f', 1), now(), now() + interval '12 hours');

-- 1 is on without walk-ins, 2 on with them, 3 is for women with walk-ins, 4 has walk-ins and 4 places, all taken.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() - interval '1 hour', now() + interval '1 hour', 4, 'confirmed', au, false, wi
  from (values (1, 'open', false), (2, 'open', true), (3, 'women', true), (4, 'open', true)) x(n, au, wi);
insert into private.event_perks (event_id, cafe_id, perk) values (pg_temp.id('e', 1), pg_temp.id('c', 1), 'double_punch');
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.id('e', 1), pg_temp.uid(1), 'going'), (pg_temp.id('e', 1), pg_temp.uid(2), 'going'), (pg_temp.id('e', 3), pg_temp.uid(12), 'going'),
  (pg_temp.id('e', 2), pg_temp.uid(13), 'declined'),
  (pg_temp.id('e', 4), pg_temp.uid(21), 'going'), (pg_temp.id('e', 4), pg_temp.uid(22), 'going'), (pg_temp.id('e', 4), pg_temp.uid(23), 'going'), (pg_temp.id('e', 4), pg_temp.uid(24), 'going');
insert into public.event_rsvps (event_id, user_id, status, walk_in_at) values (pg_temp.id('e', 3), pg_temp.uid(21), 'going', now());

create function pg_temp.pass(n integer, step integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.id('d', n)
$$;
-- "can_check_in reason going has_room perk attended" of event e.
create function pg_temp.sees(n integer, e integer) returns text language sql as $$
  select concat_ws(' ', x ->> 'can_check_in', coalesce(x ->> 'reason', '-'), x ->> 'going', x ->> 'has_room', x ->> 'perk', x ->> 'attended')
    from jsonb_array_elements(public.staff_scan('tok-07', pg_temp.pass(n)) -> 'events') x where x ->> 'id' = pg_temp.id('e', e)::text
$$;
create function pg_temp.scan(n integer, e integer, drinks integer, step integer default 0) returns text language sql as $$
  select concat_ws(' ', r ->> 'status', r ->> 'punches_added', r -> 'event' ->> 'attendance', r -> 'event' ->> 'xp', r -> 'event' ->> 'bonus_punches', r -> 'event' ->> 'no_xp_reason')
    from public.staff_record_visit('tok-07', pg_temp.pass(n, step), drinks, pg_temp.id('e', e)) r
$$;
create function pg_temp.there(e integer) returns text language sql as $$
  select coalesce(string_agg(right(a.user_id::text, 2), ',' order by a.user_id), '') from public.event_attendance a where a.event_id = pg_temp.id('e', e)
$$;

-- The barista's screen before the drinks -------------------------------------------------------------------
select is(pg_temp.sees(2, 1), 'true - true true double_punch false', 'a verified person with a place');
select is(pg_temp.sees(w.n, w.e), 'false not_on_list false false none false', 'one and the same line: ' || w.why)
  from (values (1, 1, 'a place, and not verified'), (3, 1, 'verified, no place, no walk-ins'), (1, 2, 'walk-ins, and not verified'), (11, 3, 'a man at one for women'), (1, 3, 'not verified, at one for women'), (4, 3, 'its organiser, a man'), (7, 3, 'a banned woman at one for women'),
               (12, 3, 'a man with a place from before'), (13, 2, 'declined'), (7, 2, 'banned'), (11, 4, 'full'), (5, 2, 'the co-host, not verified')) w(n, e, why);
select is(pg_temp.sees(11, 2), 'true - false true none false', 'a walk-in, while there is room');
select is(pg_temp.sees(21, 3), 'true - true true none false', 'a woman who walked in with the app');
select ok(public.staff_scan('tok-07', pg_temp.pass(1))::text !~* 'verif|woman|women|declin', 'no word of why');

-- What it is called: an event for women is not named at the counter over somebody who is not on its list.
create function pg_temp.named(n integer, e integer) returns text language sql as $$
  select concat_ws(' / ', coalesce(x ->> 'title', '-'), coalesce(x ->> 'community_name', '-'))
    from jsonb_array_elements(public.staff_scan('tok-07', pg_temp.pass(n)) -> 'events') x where x ->> 'id' = pg_temp.id('e', e)::text
$$;
select is(pg_temp.named(w.n, w.e), w.said, 'named: ' || w.why)
  from (values (11, 3, '- / -', 'not for a man at one for women'), (1, 3, '- / -', 'nor for somebody not verified'), (4, 3, '- / -', 'nor for its organiser, a man'),
               (12, 3, '- / -', 'nor for a man with a place from before'), (21, 3, 'Evening 3 / Page Turners', 'for a woman with a place'),
               (22, 3, 'Evening 3 / Page Turners', 'and for a woman who can walk in'), (3, 1, 'Evening 1 / Page Turners', 'one open to all, also for who is not on its list')) w(n, e, said, why);

-- Recording ----------------------------------------------------------------------------------------------------
select is(pg_temp.scan(2, 1, 2), 'recorded 4 true 30 2', 'a place: attendance, XP and the perk');
select is(pg_temp.sees(2, 1), 'false - true true double_punch true', 'then they are in');
select is(pg_temp.scan(1, 1, 2), 'recorded 2 false 0 0 not_on_list', 'not verified: punches as usual and no attendance, perk or XP for it');
select is((select sum(x.delta)::integer from public.xp_ledger x where x.user_id = pg_temp.uid(1)), 60, 'and the XP of the drinks and the first visit');
select is(pg_temp.scan(11, 3, 1), 'recorded 1 false 0 0 not_on_list', 'a man at one for women: the same answer');
select is((select string_agg(coalesce(s.result #>> '{event,title}', '-') || ' ' || coalesce(s.result #>> '{event,community_name}', '-'), ', ' order by s.seq)
             from private.visit_results s join public.visits v on v.id = s.visit_id where v.user_id in (pg_temp.uid(1), pg_temp.uid(11))),
  'Evening 1 Page Turners, - -', 'and the one for women is not named in it either');
select is(pg_temp.scan(13, 2, 1), 'recorded 1 false 0 0 not_on_list', 'declined: the same');
select is(pg_temp.scan(3, 4, 1), 'recorded 1 false 0 0 not_on_list', 'full: the same');
create temp table before_it as select (select count(*) from public.visits) as visits, (select count(*) from private.visit_results) as results;
select is(pg_temp.scan(w.n, w.e, 0, 1), 'not_on_list', '0 drinks: nothing to record, ' || w.why)
  from (values (1, 1, 'not verified'), (11, 3, 'a man at one for women'), (1, 3, 'not verified, at one for women'), (4, 3, 'its organiser, a man'), (13, 2, 'declined'), (3, 4, 'full')) w(n, e, why);
select is((select count(*) from public.visits) || ' ' || (select count(*) from private.visit_results), (select visits || ' ' || results from before_it), 'and nothing was');
select is(pg_temp.scan(12, 2, 0), 'recorded 0 true 30 0', 'a walk-in with 0 drinks');
select is(pg_temp.scan(14, 2, 1) || ', ' || pg_temp.scan(22, 2, 0) || ', ' || pg_temp.scan(23, 2, 0), 'recorded 1 true 30 0, recorded 0 true 30 0, recorded 0 true 30 0', 'and three more');
select is(pg_temp.scan(24, 2, 0), 'not_on_list', 'until it is full');
select is(pg_temp.scan(21, 4, 0), 'recorded 0 true 30 0', 'somebody with a place gets in when it is full');
select is(pg_temp.scan(21, 3, 0, 1), 'recorded 0 true 30 0', 'and at one for women');
select is(pg_temp.scan(6, 2, 0), 'staff_here', 'the café''s own staff: refused as before');
select is(pg_temp.there(1) || ' / ' || pg_temp.there(2) || ' / ' || pg_temp.there(3) || ' / ' || pg_temp.there(4), '02 / 12,14,22,23 / 21 / 21', 'the attendance that is there');
select is(pg_temp.scan(2, 1, 1, 1), 'recorded 1 false 0 0 already_attended', 'once per event, as before');
select is(pg_temp.scan(4, 2, 0) || ' / ' || pg_temp.scan(4, 1, 0, 1), 'not_on_list / not_on_list', 'the organiser needs a place too');

-- XP and the board follow --------------------------------------------------------------------------------------------
select is((select count(*) from public.xp_ledger x where x.source = 'event'), 7::bigint, 'event XP for each attendance and no other');
select is(pg_temp.as_person(21, $$select count(*) from public.event_attendance$$), '0', 'the attendance itself is not for reading, not even one''s own');
create function pg_temp.board(n integer) returns text language sql as $$
  select pg_temp.as_person(n, $q$select concat_ws(' ', r ->> 'attended', r ->> 'events', r ->> 'cafes') from jsonb_array_elements(public.community_board('Lahore') -> 'rows') r$q$)
$$;
select is(pg_temp.board(3), '7 4 ["Lantern Coffee House"]', 'a verified woman''s board counts every event');
select is(pg_temp.board(2), '6 3 ["Lantern Coffee House"]', 'a man''s has no trace of one for women');
-- What was scanned today would say that an event is on; test 256 has the day after.
select is(pg_temp.board(1), null, 'and somebody who is not verified reads nothing of today');

select * from finish();
rollback;
