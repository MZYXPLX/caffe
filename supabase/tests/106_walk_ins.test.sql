-- Walking in: from 30 minutes before the start to the end, while there is room, for people who may come.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('06000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '0600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
select pg_temp.uid(n), '923006000' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '06000000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-06', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Organiser'),
  (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host');

-- 1 is on with walk-ins, 2 on without, 3 opens this moment, 4 in a second, 5 ends this moment, 6 ended a second ago,
-- 7 is for women, 8 starts in 10 minutes with 4 places, 9 is cancelled, 10 is on with approval.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + s, now() + e, 4, st::public.event_status, au, ap, wi
  from (values (1, interval '-1 hour', interval '1 hour', 'confirmed', 'open', false, true), (2, interval '-1 hour', interval '1 hour', 'confirmed', 'open', false, false),
               (3, interval '30 minutes', interval '2 hours', 'confirmed', 'open', false, true), (4, interval '31 minutes', interval '2 hours', 'confirmed', 'open', false, true),
               (5, interval '-2 hours', interval '1 minute', 'confirmed', 'open', false, true), (6, interval '-2 hours', interval '-1 second', 'confirmed', 'open', false, true),
               (7, interval '-1 hour', interval '1 hour', 'confirmed', 'women', true, true), (8, interval '10 minutes', interval '2 hours', 'confirmed', 'open', false, true),
               (9, interval '-1 hour', interval '1 hour', 'cancelled', 'open', false, true), (10, interval '-1 hour', interval '1 hour', 'confirmed', 'open', true, true)
       ) x(n, s, e, st, au, ap, wi);
insert into public.devices (id, user_id, platform, push_token, created_at)
values (pg_temp.id('d', 4), pg_temp.uid(4), 'ios', 'ExponentPushToken[t4]', now() - interval '1 hour');
delete from private.push_outbox;
delete from public.notifications;

create function pg_temp.walk(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select (r ->> ''status'') || '' '' || (r ->> ''walk_in'') || '' '' || (r ->> ''places_left'') from public.walk_in(pg_temp.id(''e'', ' || e || ')) r')
$$;
create function pg_temp.button(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select public.event_page(pg_temp.id(''e'', ' || e || ')) -> ''button'' ->> ''kind''')
$$;

-- Who, and when ----------------------------------------------------------------------------------------
-- Who is not verified has an event until the end of its day: in the first hour after midnight this one began yesterday.
select is(pg_temp.button(w.n, 1), w.got, 'the button: ' || w.who)
  from (values (0, case when private.lahore_date(now() - interval '1 hour') = private.lahore_date(now()) then 'verify' end, 'signed out'),
               (1, case when private.lahore_date(now() - interval '1 hour') = private.lahore_date(now()) then 'verify' end, 'not verified'), (6, 'verify', 'staff, not verified'), (2, 'walkIn', 'a verified man'), (3, 'walkIn', 'a verified woman')) w(n, got, who);
select is(left(pg_temp.walk(0, 1), 5), '42501', 'walking in: signed out');
select is(pg_temp.walk(w.n, 1), w.got, 'walking in: ' || w.who)
  from (values (1, 'CF164 verify', 'not verified'), (5, 'CF164 verify', 'the co-host, not verified'),
               (7, 'CF164 verify', 'banned'), (2, 'going true 3', 'a verified man'), (3, 'going true 2', 'a verified woman')) w(n, got, who);
select is(pg_temp.walk(2, 1), 'going true 2', 'a second tap changes nothing');
select is(pg_temp.button(2, 1), 'walkedIn', 'and the button says it is theirs');
select is(pg_temp.walk(w.n, w.e), w.got, w.why)
  from (values (2, 2, 'CF170 no_walk_ins', 'walk-ins are off'), (2, 4, 'CF171 not_on', 'too early'), (2, 6, 'CF171 not_on', 'over'),
               (2, 9, 'CF011 not_open', 'cancelled'), (2, 99, 'P0002 not_found', 'no such event'), (2, 5, 'going true 3', 'in the last minute'),
               (2, 3, 'going true 3', '30 minutes before the start'), (2, 10, 'going true 3', 'approval does not stand in the way')) w(n, e, got, why);
select is(pg_temp.button(2, 2), null, 'no button where walk-ins are off and it has started');
select is(pg_temp.walk(w.n, 7), w.got, 'one for women: ' || w.who)
  from (values (1, 'P0002 not_found', 'not verified'), (2, 'P0002 not_found', 'a verified man'), (4, 'P0002 not_found', 'the organiser, a man'),
               (5, 'CF164 verify', 'the co-host, not verified'), (7, 'P0002 not_found', 'a banned woman'), (3, 'going true 3', 'a verified woman')) w(n, got, who);
-- 15 says she is a woman and waits for an answer, 16 was verified as one until it was taken back, 17 was corrected.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at)
values (pg_temp.uid(15), array['straight', 'left', 'right'], now(), 'waiting', true, 8, now());
select pg_temp.verify(n, true) from generate_series(16, 17) n;
select is(pg_temp.as_person(9, format('select public.take_back_verification(%L, %L)::text', pg_temp.uid(16), 'The video was of somebody else')) ~ '^[0-9A-Z]{5} ', false, 'one is taken back');
select is(pg_temp.as_person(9, format('select public.correct_verified_woman(%L, false, %L)::text', pg_temp.uid(17), 'Chosen by mistake')) ~ '^[0-9A-Z]{5} ', false, 'one is corrected');
-- The whole answer: what came back, or the refusal with its words. "more" is the rest of the arguments.
create function pg_temp.refused(n integer, f text, e integer, more text default '') returns text language plpgsql as $$
declare v_detail text;
begin
  perform pg_temp.login(n);
  begin
    execute format('select public.%I(%L%s)::text', f, pg_temp.id('e', e), more) into v_detail;
    v_detail := 'let in: ' || coalesce(v_detail, 'nothing');
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail;
    v_detail := sqlstate || ' ' || v_detail || ' ' || sqlerrm;
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v_detail;
end $$;
select ok(pg_temp.refused(2, 'walk_in', 99) ~ '^P0002 not_found ' and pg_temp.refused(2, 'walk_in', 99) !~* 'wom[ae]n|verif', 'the answer for no such event says nothing of women or verifying');
select is(pg_temp.refused(w.n, 'walk_in', 7), pg_temp.refused(2, 'walk_in', 99), 'walking in at one for women is refused like no such event: ' || w.who)
  from (values (1, 'not verified'), (2, 'a verified man'), (4, 'the organiser, a man'), (7, 'a banned woman'), (11, 'another man'),
               (15, 'a woman who waits for an answer'), (16, 'taken back'), (17, 'corrected')) w(n, who);
-- 11 is for women as well and starts in 10 minutes, so that Going and "Walk in" are both open at it.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins)
values (pg_temp.id('e', 11), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening 11', now() + interval '10 minutes', now() + interval '2 hours', 4, 'confirmed', 'women', true, true);
select is(pg_temp.refused(w.n, 'walk_in', 11), pg_temp.refused(w.n, 'rsvp_going', 11), 'and in the same words as Going: ' || w.who)
  from (values (1, 'not verified'), (2, 'a verified man'), (4, 'the organiser, a man'), (5, 'the co-host, not verified'), (7, 'a banned woman'),
               (15, 'a woman who waits for an answer'), (16, 'taken back'), (17, 'corrected')) w(n, who);
select is(pg_temp.refused(w.n, 'walk_in', 11), pg_temp.refused(2, 'walk_in', 99), 'which are those for no such event: ' || w.who)
  from (values (1, 'not verified'), (2, 'a verified man'), (4, 'the organiser, a man'), (16, 'taken back'), (17, 'corrected')) w(n, who);
select ok(pg_temp.refused(5, 'walk_in', 11) ~ '^CF164 verify ' and pg_temp.refused(5, 'walk_in', 11) !~* 'wom[ae]n', 'its co-host who is not verified is asked to verify, as at every event, with no word of women');
select is((select count(*) from public.event_rsvps r where r.event_id = pg_temp.id('e', 11)), 0::bigint, 'and nobody has a place at it');
-- Every function that takes an event's id answers for one that is not available as for one that is not there.
select is(pg_temp.refused(w.n, f.name, 11, f.more), pg_temp.refused(w.n, f.name, 99, f.more), f.name || ' does not tell that it exists: ' || w.who)
  from (values (1, 'not verified'), (2, 'a verified man'), (6, 'a barista of its café'), (7, 'a banned woman'), (17, 'corrected')) w(n, who)
  cross join (values ('rsvp_going', ''), ('rsvp_cancel', ''), ('walk_in', ''), ('cancel_event', ''), ('change_event', ', p_capacity => 8'),
                     ('answer_join_request', format(', %L, ''approve''', pg_temp.uid(3))), ('event_join_requests', ''), ('event_page', ''), ('event_button', ''),
                     ('event_shown_going', ''), ('owner_event_request', ''), ('owner_event_run', ''), ('owner_answer_event', ', true'),
                     ('owner_event_perk', ''), ('owner_set_event_perk', ', ''none''')) f(name, more)
 -- The café's own staff may know of it, so for the barista only what is the owner's is the same.
 where w.n <> 6 or f.name like 'owner%';
select is(pg_temp.refused(2, f.name, 11, f.more), 'P0002 not_found no such event', 'and the words are these: ' || f.name)
  from (values ('rsvp_going', ''), ('rsvp_cancel', ''), ('walk_in', ''), ('cancel_event', ''), ('change_event', ', p_capacity => 8'),
               ('answer_join_request', format(', %L, ''approve''', pg_temp.uid(3)))) f(name, more);
select is(pg_temp.refused(2, f.name, 11, f.more), '42501  only the café''s owner can do this', 'and these: ' || f.name)
  from (values ('owner_event_perk', ''), ('owner_set_event_perk', ', ''none''')) f(name, more);
select is(pg_temp.refused(8, 'owner_event_perk', 11), 'let in: none', 'its owner reads the perk');
select is(left(pg_temp.walk(0, 7), 5), '42501', 'signed out: as for every event');
select is(pg_temp.button(w.n, 7), null, 'nor is there a button: ' || w.n) from (values (0), (1), (2), (15), (16), (17)) w(n);
select is((select string_agg(right(r.user_id::text, 2) || ' ' || r.status, ', ' order by r.user_id) from public.event_rsvps r where r.event_id = pg_temp.id('e', 7)), '03 going', 'the only place at it is the verified woman''s');
select is((select count(*) from public.notifications x where x.user_id = pg_temp.uid(4) and x.kind = 'walk_in' and x.target ->> 'eventId' = pg_temp.id('e', 7)::text), 1::bigint, 'and the organiser heard of her only');

-- Room ---------------------------------------------------------------------------------------------------
select is(pg_temp.walk(11, 1) || ', ' || pg_temp.walk(12, 1), 'going true 1, going true 0', 'the last place');
select is(pg_temp.walk(13, 1), 'CF013 full', 'goes to one person');
select is(pg_temp.button(13, 1), null, 'and there is no button without room');
select is(pg_temp.as_person(12, $$select public.rsvp_cancel(pg_temp.id('e', 1)) ->> 'status'$$), 'cancelled', 'a walk-in place can be given back while it is on');
select is(pg_temp.walk(13, 1), 'going true 0', 'and somebody else has it');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 2), pg_temp.uid(14), 'going'), (pg_temp.id('e', 10), pg_temp.uid(14), 'declined');
select is(pg_temp.as_person(14, $$select public.rsvp_cancel(pg_temp.id('e', 2)) ->> 'status'$$), 'CF012 started', 'an ordinary place cannot, as before');
select is(pg_temp.walk(14, 10), 'CF015 declined', 'somebody the organisers declined does not walk in');

-- The waitlist goes first until the start -----------------------------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status, queued_at)
select pg_temp.id('e', 8), pg_temp.uid(n), case when n < 14 then 'going' else 'waitlist' end::public.rsvp_status, case when n = 14 then now() end from unnest(array[2, 11, 12, 14]) n;
insert into public.event_rsvps (event_id, user_id, status, queued_at) values (pg_temp.id('e', 8), pg_temp.uid(1), 'waitlist', now() - interval '1 hour');
select is(pg_temp.walk(13, 8), 'CF013 full', 'the free place goes to who waits');
select is((select string_agg(right(r.user_id::text, 2) || ' ' || r.status, ', ' order by r.user_id) from public.event_rsvps r
            where r.event_id = pg_temp.id('e', 8) and r.user_id in (pg_temp.uid(1), pg_temp.uid(14))), '01 waitlist, 14 waitlist', 'a refusal undoes what it did');
select is(pg_temp.walk(14, 8), 'going false 0', 'and they have it when they tap, as an ordinary place');

-- The organisers hear it ------------------------------------------------------------------------------------------
create function pg_temp.heard(n integer, p integer, e integer) returns text language sql as $$
  select x.title || ' / ' || x.body from public.notifications x
   where x.user_id = pg_temp.uid(n) and x.kind = 'walk_in' and x.source_key = 'walk_in:' || pg_temp.id('e', e) || ':' || md5(pg_temp.id('e', e)::text || pg_temp.uid(p)::text)
$$;
select is(pg_temp.heard(4, 2, 1), 'Person02 is walking in / Evening 1.', 'the organiser: the first name and the event');
select is(pg_temp.heard(5, 2, 1), 'Person02 is walking in / Evening 1.', 'the co-host, who is not verified, too');
select is(pg_temp.heard(2, 3, 1) , null, 'nobody else');
select is((select count(*) from public.notifications x where x.kind = 'walk_in' and x::text ~* 'lantern|copperfield'), 0::bigint, 'it never says where');
select is((select count(*) from private.push_outbox o where o.user_id = pg_temp.uid(4) and o.kind = 'walk_in' and o.urgent), (select count(*) from public.notifications x where x.user_id = pg_temp.uid(4) and x.kind = 'walk_in'),
  'each is queued as an urgent push');
select is((select x.target - 'picture' from public.notifications x where x.user_id = pg_temp.uid(4) and x.title like 'Person02%' order by x.id limit 1),
  jsonb_build_object('screen', 'organiserEvent', 'communityId', pg_temp.id('a', 1), 'eventId', pg_temp.id('e', 1)), 'it opens the hosts'' page of the event');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(4), pg_temp.uid(21));
select is(pg_temp.walk(21, 5), 'going true 2', 'a person the organiser blocked');
select is(pg_temp.heard(4, 21, 5), 'Someone is walking in / Evening 5.', 'has no name for that organiser');
select is((select x.target ->> 'picture' from public.notifications x where x.user_id = pg_temp.uid(4) and x.title like 'Someone%'), null, 'and no picture');
select is(pg_temp.heard(5, 21, 5), 'Person21 is walking in / Evening 5.', 'and one for the other');

select * from finish();
rollback;
