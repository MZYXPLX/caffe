-- Going, asking and the waitlist are for verified people, and an event for women for verified women. The
-- organiser's tools need a verified organiser, and warn when a text says where an event is.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('05000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '0500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
select pg_temp.uid(n), '923005000' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '05000000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-05', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Organiser'),
  (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host');

-- 1 open, 2 for women with approval, 3 open with approval, 4 for women without, 5 open. 4 places each.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + interval '2 days', now() + interval '2 days 2 hours',
       cap, 'confirmed', au, ap
  from (values (1, 4, 'open', false), (2, 4, 'women', true), (3, 4, 'open', true), (4, 4, 'women', false), (5, 4, 'open', false)) x(n, cap, au, ap);

create function pg_temp.go(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select public.rsvp_going(pg_temp.id(''e'', ' || e || ')) ->> ''status''')
$$;
create function pg_temp.leave(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select public.rsvp_cancel(pg_temp.id(''e'', ' || e || ')) ->> ''status''')
$$;
create function pg_temp.at(n integer, e integer) returns text language sql as $$
  select r.status::text from public.event_rsvps r where r.event_id = pg_temp.id('e', e) and r.user_id = pg_temp.uid(n)
$$;

-- Who may -------------------------------------------------------------------------------------------
select is(left(pg_temp.go(0, e), 5), '42501', 'signed out: nothing') from unnest(array[1, 2]) e;
select is(pg_temp.go(w.n, 1), w.got, 'Going at an open event: ' || w.who)
  from (values (1, 'CF164 verify', 'not verified'), (5, 'CF164 verify', 'the co-host, not verified'),
               (6, 'CF164 verify', 'staff, not verified'), (7, 'CF164 verify', 'banned'), (2, 'going', 'a verified man'), (3, 'going', 'a verified woman'),
               (4, 'CF225 host', 'the organiser')) w(n, got, who);
select is(pg_temp.go(w.n, 2), w.got, 'asking at one for women: ' || w.who)
  from (values (1, 'P0002 not_found', 'not verified'), (2, 'P0002 not_found', 'a verified man'),
               (4, 'P0002 not_found', 'the organiser, a man'), (5, 'CF164 verify', 'the co-host, not verified'), (7, 'P0002 not_found', 'a banned woman'),
               (3, 'pending', 'a verified woman')) w(n, got, who);
select is(pg_temp.go(2, 99), 'P0002 not_found', 'the same as for an event that does not exist');
select is(pg_temp.go(1, 3) || ' ' || pg_temp.go(2, 3) || ' ' || pg_temp.go(21, 4), 'CF164 verify pending going', 'approval is apart from who it is for');
select is(pg_temp.leave(2, 4), 'P0002 not_found', 'nor does Cancel tell a man about one for women');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(4), pg_temp.uid(11));
select is(pg_temp.go(11, 1), 'going', 'a block by an organiser is not a refusal: the organisers can see to it with approval');

-- The waitlist passes who may not come any more ----------------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.id('e', 1), pg_temp.uid(1), 'waitlist', now() - interval '3 hours'), (pg_temp.id('e', 1), pg_temp.uid(12), 'waitlist', now() - interval '2 hours');
select is(pg_temp.leave(2, 1), 'cancelled', 'somebody gives up a place');
select is(pg_temp.at(1, 1) || ' ' || pg_temp.at(12, 1), 'waitlist going', 'the first who waits is not verified, so the next one moves up');
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.id('e', 4), pg_temp.uid(2), 'waitlist', now() - interval '3 hours'), (pg_temp.id('e', 4), pg_temp.uid(22), 'waitlist', now() - interval '2 hours');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', 4), pg_temp.uid(n), 'going' from unnest(array[3, 23, 24]) n;
select is(pg_temp.leave(21, 4), 'cancelled', 'and at one for women');
select is(pg_temp.at(2, 4) || ' ' || pg_temp.at(22, 4), 'waitlist going', 'a man on its waitlist is passed too');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 5), pg_temp.uid(1), 'going');
select is(pg_temp.leave(1, 5), 'cancelled', 'somebody who is not verified can still give up a place from before');

-- Requests --------------------------------------------------------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 3), pg_temp.uid(1), 'pending');
create function pg_temp.requests(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select string_agg(right(x ->> ''user_id'', 2), '','') from jsonb_array_elements(public.event_join_requests(pg_temp.id(''e'', ' || e || '))) x')
$$;
create function pg_temp.reply(e integer, n integer, a text) returns text language sql as $$
  select pg_temp.as_person(4, format('select public.answer_join_request(%L, %L, %L) ->> ''status''', pg_temp.id('e', e), pg_temp.uid(n), a))
$$;
select is(pg_temp.requests(4, 3), '02', 'the organiser reads requests of people who may come');
select is(left(pg_temp.reply(3, 1, 'approve'), 5), 'CF018', 'and cannot give a place to somebody who is not verified');
select isnt(left(pg_temp.reply(3, 2, 'approve'), 5), 'CF018', 'but to somebody who is');
select is(pg_temp.at(2, 3), 'going', 'who has it then');
select is(left(pg_temp.requests(2, 3), 5), '42501', 'nobody else reads them');

-- Proposing and changing -----------------------------------------------------------------------------------------
create function pg_temp.ask(n integer, title text, audience text, more text default '') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.propose_event(%L, %L, %L, now() + interval ''6 days'', now() + interval ''6 days 2 hours'', 10, ''Bring a cup'', %L%s)::text',
    pg_temp.id('a', 1), pg_temp.id('c', 1), title, audience, more))
$$;
select is(pg_temp.ask(w.n, 'New evening', 'open'), w.got, 'asking a café for an event: ' || w.who)
  from (values (1, '42501 not_organiser', 'not an organiser'), (5, 'CF164 verify', 'the co-host, not verified')) w(n, got, who);
create function pg_temp.kind(title text) returns text language sql as $$
  select concat_ws(' ', e.audience, e.approval, e.walk_ins) from public.events e where e.title = $1 order by e.created_at desc limit 1
$$;
select is(pg_temp.ask(4, 'Plain', 'open')::jsonb -> 'warnings', '[]'::jsonb, 'an organiser who is verified asks');
select is(pg_temp.kind('Plain'), 'open f f', 'open: no approval and no walk-ins unless they say so');
select pg_temp.ask(4, 'Old app', 'adults');
select is(pg_temp.kind('Old app'), 'open t f', 'an app that still says 18 and over gets an open event with approval');
select pg_temp.ask(4, 'Women', 'women');
select is(pg_temp.kind('Women'), 'women t f', 'for women, as an app before this one means it');
select pg_temp.ask(4, 'Women free', 'women', ', p_approval => false, p_walk_ins => true');
select is(pg_temp.kind('Women free'), 'women f t', 'approval and walk-ins as the organiser chooses');
select is(pg_temp.ask(4, 'Late at Lantern', 'open')::jsonb -> 'warnings', '["cafe"]'::jsonb, 'a title that names the café goes through, with a warning');

create function pg_temp.change(n integer, args text) returns text language sql as $$
  select pg_temp.as_person(n, 'select public.change_event(pg_temp.id(''e'', 5), ' || args || ')::text')
$$;
select is(pg_temp.change(4, $$p_walk_ins => true$$)::jsonb -> 'warnings', '[]'::jsonb, 'walk-ins can be turned on later');
select is((select e.walk_ins from public.events e where e.id = pg_temp.id('e', 5)), true, 'and they are');
select is(pg_temp.change(4, $$p_capacity => 5$$) is not null and (select e.walk_ins from public.events e where e.id = pg_temp.id('e', 5)), true, 'another change leaves them alone');
select is(pg_temp.change(4, $$p_description => 'On Copperfield Road'$$)::jsonb -> 'warnings', '["street"]'::jsonb, 'a description with the street: a warning');
select is(pg_temp.change(5, $$p_starts_at => now() + interval '3 days', p_ends_at => now() + interval '3 days 2 hours'$$), 'CF164 verify', 'moving it needs a verified organiser');
select is(pg_temp.change(5, $$p_description => 'At Lantern'$$), 'CF164 verify', 'an organiser who is not verified does not write over a description, or learn from a warning where it is');
select is(pg_temp.as_person(5, $$select string_agg(coalesce(x ->> 'cafe_id', 'none'), ',') from jsonb_array_elements(public.organiser_events(pg_temp.id('a', 1))) x$$) ~ 'c05', false, 'nor the café in their list');
select is(pg_temp.as_person(4, $$select string_agg(distinct x ->> 'cafe_id', ',') from jsonb_array_elements(public.organiser_events(pg_temp.id('a', 1))) x$$), pg_temp.id('c', 1)::text, 'a verified one reads it');

-- Announcements, and asking before it is sent ---------------------------------------------------------------------------
select is(pg_temp.as_person(w.n, format('select public.event_text_warnings(%L, %L)::text', pg_temp.id('a', 1), w.said)), w.got, 'before it is sent: ' || w.who)
  from (values (4, 'See you at Lantern on Copperfield Road', '["cafe", "street"]', 'both'), (4, 'See you there', '[]', 'neither'),
               (5, 'See you at Lantern', 'CF164 verify', 'an organiser who is not verified'), (2, 'See you at Lantern', '42501 not_organiser', 'not an organiser'),
               (0, 'See you at Lantern', '42501', 'signed out')) w(n, said, got, who) where w.n <> 0;
select is(pg_temp.as_person(4, format('select public.event_text_warnings(%L, %L, %L)::text', pg_temp.id('a', 1), 'At Quince', pg_temp.id('c', 2))), '["cafe"]', 'with the café that is about to be asked');
select is(pg_temp.as_person(4, format('select public.post_announcement(%L, %L) -> ''warnings''', pg_temp.id('a', 1), 'Lantern at eight')), '["cafe"]', 'an announcement goes out, with a warning');

select * from finish();
rollback;
