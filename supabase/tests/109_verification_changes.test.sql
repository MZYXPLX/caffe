-- Taking an approval back and correcting whether somebody is a woman: who may, what is kept, and what happens
-- to the places the person holds.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('09000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '0900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
select pg_temp.uid(n), '923009000' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '09000000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-09', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Organiser'),
  (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host');

insert into private.verification_reviewers (user_id, scope) values (pg_temp.uid(11), 'women'), (pg_temp.uid(12), 'others');
-- 1 open and full, 2 for women and full, 3 for women and on, with 3 scanned in, 4 is over.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + s, now() + s + interval '2 hours', 4, st::public.event_status, au
  from (values (1, interval '2 days', 'confirmed', 'open'), (2, interval '3 days', 'confirmed', 'women'), (3, interval '-1 hour', 'confirmed', 'women'),
               (4, interval '-3 days', 'done', 'open')) x(n, s, st, au);
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(n), 'going'
  from (values (1, 3), (1, 2), (1, 21), (1, 22), (2, 3), (2, 21), (2, 22), (2, 23), (3, 3), (4, 3)) x(e, n);
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.id('e', 1), pg_temp.uid(1), 'waitlist', now() - interval '2 hours'), (pg_temp.id('e', 1), pg_temp.uid(14), 'waitlist', now()),
  (pg_temp.id('e', 2), pg_temp.uid(24), 'waitlist', now());
insert into public.visits (id, user_id, cafe_id, staff_id, code_window, drinks, event_id, created_at)
select pg_temp.id('d', 1), pg_temp.uid(3), pg_temp.id('c', 1), pg_temp.id('f', 1), 1, 1, pg_temp.id('e', 3), now();
insert into public.event_attendance (event_id, user_id, visit_id) values (pg_temp.id('e', 3), pg_temp.uid(3), pg_temp.id('d', 1));
insert into public.devices (id, user_id, platform, push_token, created_at) values (pg_temp.id('d', 1), pg_temp.uid(3), 'ios', 'ExponentPushToken[t3]', now() - interval '1 hour');
delete from public.notifications;

create function pg_temp.at(e integer) returns text language sql as $$
  select string_agg(right(r.user_id::text, 2) || ' ' || r.status, ', ' order by r.user_id) from public.event_rsvps r
   where r.event_id = pg_temp.id('e', e) and r.status <> 'cancelled'
$$;
create function pg_temp.take(n integer, p integer, note text default 'The video was of somebody else') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.take_back_verification(%L, %L)::text', pg_temp.uid(p), note))
$$;
create function pg_temp.correct(n integer, p integer, woman boolean, note text default 'Chosen by mistake') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.correct_verified_woman(%L, %L, %L)::text', pg_temp.uid(p), woman, note))
$$;
create function pg_temp.found(n integer, s text default '') returns text language sql as $$
  select pg_temp.as_person(n, format('select string_agg(right(x ->> ''person_id'', 2), '','' order by x ->> ''person_id'') from jsonb_array_elements(public.verification_people(%L)) x', s))
$$;

-- Who may -----------------------------------------------------------------------------------------------------
select is(left(pg_temp.take(w.n, 3), 5), '42501', 'taking back is for the team: ' || w.n) from (values (0), (1), (2), (4), (8)) w(n);
select is(left(pg_temp.correct(w.n, 3, false), 5), '42501', 'correcting too: ' || w.n) from (values (0), (1), (2), (4), (8)) w(n);
select is(left(pg_temp.found(w.n), 5), '42501', 'and the list: ' || w.n) from (values (0), (1), (2), (4), (8)) w(n);
select ok(not has_table_privilege('authenticated', 'private.verification_changes', 'select'), 'nobody reads the notes directly');
select is(pg_temp.found(11), '03,07,21,22,23,24', 'a reviewer of women finds women, a banned one as well');
select is(pg_temp.found(12), '02,04,11,13,14', 'one of the others finds the others, and not themselves');
select is(pg_temp.correct(12, 12, true), 'P0002 not_found', 'nobody changes their own');
select is(pg_temp.found(9, 'person03'), '03', 'an admin finds everybody, by name');
select is(pg_temp.take(12, 3), 'P0002 not_found', 'somebody outside the reviewer''s scope is not there');
select is(pg_temp.take(9, 1), 'P0002 not_found', 'nor is somebody who is not verified');
select is(pg_temp.take(11, 3, '  '), '22023 note', 'a note is needed');
select is(pg_temp.take(11, 3, repeat('a', 301)), '22023 note', 'of 300 characters at most');
select is(pg_temp.correct(11, 3, true), '55000 no_change', 'she is a woman already');

-- Corrected to not a woman ------------------------------------------------------------------------------------------
insert into public.notifications (user_id, kind, title, body, target, source_key) values
  (pg_temp.uid(3), 'event', 'A new event', 'Evening 2', jsonb_build_object('screen', 'event', 'eventId', pg_temp.id('e', 2)), 'new_event:x');
select is(pg_temp.correct(11, 3, false), '', 'a reviewer in scope corrects it');
select is(pg_temp.at(2), '21 going, 22 going, 23 going, 24 going', 'the place at one for women goes to who waited');
select is(pg_temp.at(1), '01 waitlist, 02 going, 03 going, 14 waitlist, 21 going, 22 going', 'the open one stays');
select is(pg_temp.at(3), '03 going', 'and one they were scanned in at');
select is((select count(*) from public.event_attendance a where a.user_id = pg_temp.uid(3)), 1::bigint, 'attendance is not taken away');
select is(private.is_verified(pg_temp.uid(3))::text || ' ' || private.is_verified_woman(pg_temp.uid(3)), 'true false', 'still verified');
select is(pg_temp.as_person(3, $$select public.event_page(pg_temp.id('e', 2))::text$$), null, 'and does not see it any more');
select is((select count(*) from public.notifications x where x.user_id = pg_temp.uid(3) and x.source_key = 'new_event:x'), 0::bigint, 'nor the notice about it');
select ok(exists (select 1 from public.notifications x where x.user_id = pg_temp.uid(3) and x.title = 'Your verification was corrected' and x::text !~* 'woman|women|mistake'),
  'they are told that something was corrected, not what the note says');
select is((select string_agg(o.title || ' / ' || o.body, ', ') from private.push_outbox o join public.notifications x on x.id = o.notification_id where x.title = 'Your verification was corrected'),
  'A message from the Commotion team / Open the app to read it.', 'and a locked screen says nothing of it');
select is(pg_temp.correct(9, 3, true), '', 'an admin puts it back');
select is(pg_temp.at(2), '21 going, 22 going, 23 going, 24 going', 'which does not take a place from anybody');

-- Taken back ------------------------------------------------------------------------------------------------------------
select is(pg_temp.take(11, 3), '', 'a reviewer takes it back');
select is(private.is_verified(pg_temp.uid(3)), false, 'not verified any more');
select is((select t.state || ' ' || t.reason from private.verification_tries t where t.user_id = pg_temp.uid(3)), 'declined taken_back', 'as a declined request');
select is(pg_temp.at(1), '01 waitlist, 02 going, 14 going, 21 going, 22 going', 'the place goes to the first who may have it');
select is(pg_temp.at(3), '03 going', 'attendance and its place stay');
select is(pg_temp.as_person(3, $$select public.event_page(pg_temp.id('e', 1)) ->> 'verify'$$), 'true', 'they read what anybody who is not verified does');
select is(pg_temp.take(11, 3), 'P0002 not_found', 'it is taken back once');
select ok(pg_temp.as_person(3, 'select public.my_verification()::text') ~ 'Our team took the approval back' and pg_temp.as_person(3, 'select public.my_verification()::text') !~ 'somebody else',
  'the person reads that, and not the note');
select is((select string_agg(c.change || ' ' || right(c.changed_by::text, 2), ', ' order by c.id) from private.verification_changes c where c.user_id = pg_temp.uid(3)),
  'not_woman 11, woman 09, taken_back 11', 'who did what is kept');
select is(pg_temp.as_person(9, $$select public.verification_people('person21') -> 0 ->> 'changes'$$), '[]', 'and is in the list for the team');

-- Ways in that are not these functions --------------------------------------------------------------------------------------
update private.verification_tries set state = 'declined', reason = 'taken_back', woman = null where user_id = pg_temp.uid(21) and state = 'approved';
select is(pg_temp.at(1), '01 waitlist, 02 going, 14 going, 22 going', 'whoever changes a decision, the places follow');
select is(pg_temp.at(2), '22 going, 23 going, 24 going', 'all of them');
select is(pg_temp.as_person(1, $$select public.take_back_verification(pg_temp.uid(2), 'x')::text$$) ~ '^42501', true, 'and nobody does it to somebody else');

select * from finish();
rollback;
