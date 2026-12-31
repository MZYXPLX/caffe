-- The notices about events: by each person's own access, on the list and on a locked screen.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('08000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '0800000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
select pg_temp.uid(n), '923008000' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '08000000-%';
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
   extensions.st_point(74.40, 31.47, 4326)::extensions.geography, 'DHA Phase 5', '4 Willow Lane, DHA Phase 5', 'live'),
  -- Two more cafés in each neighbourhood, so that naming it tells nobody which one.
  (true, pg_temp.id('c', 8), pg_temp.id('b', 2), 'Bramble Rooms', null,
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', '9 Larch Road, Gulberg III', 'live'),
  (true, pg_temp.id('c', 10), pg_temp.id('b', 2), 'Tansy Yard', null,
   extensions.st_point(74.36, 31.52, 4326)::extensions.geography, 'Gulberg III', '3 Larch Road, Gulberg III', 'live'),
  (true, pg_temp.id('c', 11), pg_temp.id('b', 2), 'Marrow Yard', null,
   extensions.st_point(74.42, 31.48, 4326)::extensions.geography, 'DHA Phase 5', '6 Alder Lane, DHA Phase 5', 'live'),
  (true, pg_temp.id('c', 9), pg_temp.id('b', 2), 'Thimble Corner', null,
   extensions.st_point(74.41, 31.48, 4326)::extensions.geography, 'DHA Phase 5', '2 Alder Lane, DHA Phase 5', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Bilal', 'barista', null),
  (pg_temp.id('f', 2), pg_temp.id('c', 1), 'Hina', 'barista', pg_temp.uid(6)),
  (pg_temp.id('f', 3), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(8));
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-08', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Organiser'),
  (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host');

insert into public.community_members (community_id, user_id) select pg_temp.id('a', 1), pg_temp.uid(n) from unnest(array[1, 2, 3, 7]) n;
insert into public.devices (id, user_id, platform, push_token, created_at)
select pg_temp.id('d', n), pg_temp.uid(n), 'ios', 'ExponentPushToken[t' || n || ']', now() - interval '1 hour' from generate_series(1, 9) n;
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), t, '2031-06-05 18:00+05', '2031-06-05 20:00+05', 10, 'requested', au
  from (values (1, 'December read', 'open'), (2, 'Her stories', 'women'), (3, 'Poems at Lantern', 'open')) x(n, t, au);
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by)
select e.id, 'new', e.cafe_id, e.starts_at, e.ends_at, pg_temp.uid(4), now() + interval '2 days' from public.events e where e.community_id = pg_temp.id('a', 1);
delete from public.notifications;
delete from private.push_outbox;

-- "title / body" of the notices of person n whose key starts so, then the push.
create function pg_temp.heard(n integer, k text) returns text language sql as $$
  select string_agg(x.title || ' / ' || x.body, ' + ' order by x.id) from public.notifications x where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) = k
$$;
create function pg_temp.pushed(n integer, k text) returns text language sql as $$
  select string_agg(o.title || ' / ' || o.body, ' + ' order by o.id) from private.push_outbox o join public.notifications x on x.id = o.notification_id
   where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) = k
$$;

-- A new event ------------------------------------------------------------------------------------------------
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);
select ok(pg_temp.heard(2, 'new_event') ~ 'December read, Thu 5 Jun, 6 pm, in Gulberg III\.$', 'a verified member: the time and the neighbourhood');
select ok(pg_temp.heard(1, 'new_event') ~ 'December read, Thu 5 Jun, in Gulberg III\. Verify to see where\.$', 'not verified: the day and the neighbourhood');
select is(pg_temp.heard(7, 'new_event'), pg_temp.heard(1, 'new_event'), 'a banned member: the same');
delete from public.notifications;
update public.events set status = 'confirmed' where id = pg_temp.id('e', 2);
select is(pg_temp.heard(1, 'new_event') || pg_temp.heard(2, 'new_event') || pg_temp.heard(7, 'new_event'), null, 'one for women: nobody else hears of it');
select ok(pg_temp.heard(3, 'new_event') ~ 'Her stories', 'a verified woman does');
delete from public.notifications;
update public.events set status = 'confirmed' where id = pg_temp.id('e', 3);
select ok(pg_temp.heard(1, 'new_event') !~* 'lantern' and pg_temp.pushed(1, 'new_event') !~* 'lantern' and pg_temp.heard(1, 'new_event') ~ 'Page Turners',
  'a title that names the café is the community''s name for who is not verified');

-- A place, a move, a cancelled event --------------------------------------------------------------------------------
delete from public.notifications;
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(n), 'pending'
  from (values (1, 1), (1, 2), (2, 2), (2, 3)) x(e, n);
update public.event_rsvps set status = 'going';
select is((select count(*) from public.notifications x where x.user_id = pg_temp.uid(1) and x::text ~* 'lantern'), 0::bigint, 'a place, not verified: not where');
select ok(pg_temp.heard(2, 'answer') ~ '^You are going to December read / Thu 5 Jun, 6 pm at Lantern Coffee House\.$', 'verified: at the café');
select ok(pg_temp.heard(1, 'answer') ~ 'Thu 5 Jun, in Gulberg III\. Verify to see where\.$', 'and the day for who is not');
delete from public.notifications;
delete from private.push_outbox;
update public.events set cafe_id = pg_temp.id('c', 2), starts_at = '2031-06-06 18:00+05', ends_at = '2031-06-06 20:00+05' where id in (pg_temp.id('e', 1), pg_temp.id('e', 2));
select ok(pg_temp.heard(2, 'moved') ~ '^December read has moved / It is now Fri 6 Jun, 6 pm at Quince Café\.', 'moved: the new café, for a verified person');
select ok(pg_temp.heard(1, 'moved') ~ '^December read has moved / It is now Fri 6 Jun, in DHA Phase 5\. Verify to see where\.', 'the neighbourhood for who is not');
select ok(pg_temp.heard(2, 'moved') !~ 'Her stories' and pg_temp.heard(3, 'moved') ~ 'Her stories', 'a man with a place at one for women is not told about it');
select ok(exists (select 1 from private.push_outbox) and not exists (select 1 from private.push_outbox o where concat(o.title, o.body) ~* 'quince|lantern'), 'no push says where');

-- Fewer than three active cafés in the neighbourhood: the city --------------------------------------------------------
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status) values
  (true, pg_temp.id('c', 3), pg_temp.id('b', 2), 'Juniper Room', null,
   extensions.st_point(74.30, 31.55, 4326)::extensions.geography, 'Copse End', '7 Rowan Lane, Copse End', 'live'),
  (true, pg_temp.id('c', 4), pg_temp.id('b', 1), 'Sorrel and Rye', null,
   extensions.st_point(74.31, 31.55, 4326)::extensions.geography, 'Copse End', '9 Rowan Lane, Copse End', 'paused');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 3), t, '2031-07-03 18:00+05', '2031-07-03 20:00+05', 10, 'requested', 'open'
  from (values (6, 'Winter read'), (7, 'A walk in Copse End'), (8, 'Spring read')) x(n, t);
delete from public.notifications;
delete from private.push_outbox;
update public.events set status = 'confirmed' where id = pg_temp.id('e', 6);
update public.events set status = 'confirmed' where id = pg_temp.id('e', 7);
select is(pg_temp.heard(1, 'new_event'), 'Page Turners has a new event / Winter read, Thu 3 Jul, in Lahore. Verify to see where. + Page Turners has a new event / An event by Page Turners, Thu 3 Jul, in Lahore. Verify to see where.',
  'one café: a new event is in the city, and a title that names the neighbourhood is not told');
select ok(pg_temp.heard(2, 'new_event') ~ 'Winter read, Thu 3 Jul, 6 pm, in Copse End\.', 'a verified person reads the neighbourhood');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 6), pg_temp.uid(1), 'pending'), (pg_temp.id('e', 7), pg_temp.uid(1), 'pending');
update public.event_rsvps set status = 'going' where event_id in (pg_temp.id('e', 6), pg_temp.id('e', 7));
select ok(pg_temp.heard(1, 'answer') ~ 'Winter read, Thu 3 Jul, in Lahore\. Verify to see where\.', 'one café: a place');
update public.events set starts_at = '2031-07-04 18:00+05', ends_at = '2031-07-04 20:00+05' where id in (pg_temp.id('e', 6), pg_temp.id('e', 7));
select ok(pg_temp.heard(1, 'moved') ~ 'Winter read has moved / It is now Fri 4 Jul, in Lahore\. Verify to see where\. You keep your place\.', 'one café: a new time');
update public.events set status = 'cancelled', cancelled_at = now(), cancelled_by = pg_temp.uid(4), cancel_reason = 'Copse End is flooded' where id = pg_temp.id('e', 7);
select ok(pg_temp.heard(1, 'cancelled') ~ 'The organisers cancelled this event\.', 'one café: called off');
select is((select count(*) from public.notifications x where x.user_id in (pg_temp.uid(1), pg_temp.uid(7)) and x::text ~* 'copse'), 0::bigint, 'none of their notices names the neighbourhood');
select ok((select count(*) from private.push_outbox o join public.notifications x on x.id = o.notification_id where x.user_id = pg_temp.uid(1)) >= 5, 'each notice had its push');
select is((select count(*) from private.push_outbox o join public.notifications x on x.id = o.notification_id where x.user_id in (pg_temp.uid(1), pg_temp.uid(7)) and o::text ~* 'copse'), 0::bigint, 'nor does a push');
update public.cafes set status = 'live' where id = pg_temp.id('c', 4);
insert into public.cafes (id, name, location, area, status)
values (pg_temp.id('c', 5), 'Fern Yard', extensions.st_point(74.32, 31.55, 4326)::extensions.geography, 'Copse End', 'live');
delete from public.notifications;
update public.events set status = 'confirmed' where id = pg_temp.id('e', 8);
select ok(pg_temp.heard(1, 'new_event') ~ 'Spring read, Thu 3 Jul, in Copse End\. Verify to see where\.$', 'three cafés: the neighbourhood');
delete from public.notifications;
delete from private.push_outbox;
update public.events set status = 'cancelled', cancelled_at = now(), cancelled_by = pg_temp.uid(4), cancel_reason = 'Quince Café is closed' where id = pg_temp.id('e', 1);
select ok(pg_temp.heard(2, 'cancelled') ~ 'Quince Café is closed', 'cancelled: the reason, for a verified person');
select ok(pg_temp.heard(1, 'cancelled') ~ 'December read is cancelled / The organisers cancelled this event\.', 'and without what the organiser wrote for who is not');

-- Soon --------------------------------------------------------------------------------------------------------------------
delete from public.notifications;
update public.events set starts_at = now() + interval '1 hour', ends_at = now() + interval '3 hours' where id = pg_temp.id('e', 3);
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', 3), pg_temp.uid(n), 'going' from unnest(array[1, 2]) n;
update public.event_rsvps set updated_at = now() - interval '1 day' where event_id = pg_temp.id('e', 3);
delete from public.notifications;
select private.tell_events_soon();
select ok(pg_temp.heard(2, 'event_soon') ~ 'at Lantern Coffee House, .* / You have a place at Poems at Lantern\.', 'soon: where, for a verified person');
select is(pg_temp.heard(1, 'event_soon'), null, 'nothing for who is not: it would say the time');

-- The café's answer and a request that ran out ------------------------------------------------------------------------------
delete from public.notifications;
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  (pg_temp.id('e', 5), pg_temp.id('a', 1), pg_temp.id('c', 1), 'June read', '2031-06-12 18:00+05', '2031-06-12 20:00+05', 10, 'requested');
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by)
values (pg_temp.id('e', 5), 'new', pg_temp.id('c', 1), '2031-06-12 18:00+05', '2031-06-12 20:00+05', pg_temp.uid(4), now() + interval '2 days');
delete from public.notifications;
update public.event_requests set status = 'declined', reason = 'Lantern has a private party', answered_by = pg_temp.id('f', 3), answered_at = now() where event_id = pg_temp.id('e', 5);
select ok(pg_temp.heard(4, 'cafe_answer') ~ '^Lantern Coffee House declined June read / Lantern has a private party', 'the organiser reads the café''s answer');
select ok(pg_temp.heard(5, 'cafe_answer') ~ '^The café declined June read / Verify to read why\.', 'a co-host who is not verified does not read which café');

-- Announcements -------------------------------------------------------------------------------------------------------------------
delete from public.notifications;
insert into public.announcements (community_id, author_id, event_id, text, created_at) values
  (pg_temp.id('a', 1), pg_temp.uid(4), null, 'We meet at Lantern again.', now());
select ok(pg_temp.heard(2, 'announcement') ~ 'We meet at Lantern again\.', 'verified: the text');
select ok(pg_temp.heard(1, 'announcement') ~ 'It says where or when an event is\. Verify to read it\.' and pg_temp.heard(1, 'announcement') !~* 'lantern', 'not verified: not the text');
delete from public.announcements;
delete from public.notifications;
insert into public.announcements (community_id, author_id, event_id, text) values (pg_temp.id('a', 1), pg_temp.uid(4), pg_temp.id('e', 2), 'Bring a story.');
select is(pg_temp.heard(1, 'announcement') || pg_temp.heard(2, 'announcement') || pg_temp.heard(7, 'announcement'), null, 'about one for women: nobody else hears it');
select ok(pg_temp.heard(3, 'announcement') ~ 'Bring a story\.$', 'a verified woman does');

-- What was there before is cleaned up ------------------------------------------------------------------------------------------------
delete from public.notifications;
insert into public.notifications (user_id, kind, title, body, target, source_key)
select pg_temp.uid(n), 'event', 'An evening', b, jsonb_build_object('screen', 'event', 'eventId', pg_temp.id('e', e)), k || ':' || e || ':' || n
  from (values (1, 'At Lantern.', 3, 'answer'), (1, 'Anything', 3, 'cancelled'), (2, 'At Lantern.', 3, 'answer'), (2, 'Anything', 2, 'cancelled'), (3, 'Anything', 2, 'cancelled')) x(n, b, e, k);
select is(private.forget_event_notices(null), 2, 'one that says where, and one about an event for women');
select is((select string_agg(right(x.user_id::text, 2) || ' ' || x.source_key, ', ' order by x.source_key) from public.notifications x), '02 answer:3:2, 03 cancelled:2:3, 01 cancelled:3:1', 'the others stay');


select * from finish();
rollback;
